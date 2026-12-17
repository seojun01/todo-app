import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, type TestServer } from '../helpers/test-server.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;
let s: TestServer;
afterEach(() => s.close());

/** 폰(질문)과 Chat(답하는 기기)을 페어링한 서버 */
async function setup(opts: { timeoutMs?: number; pollMs?: number; graceMs?: number } = {}) {
  const ask = { workerId: '', timeoutMs: 2000, pollMs: 300, graceMs: 1000, ...opts };
  s = await startTestServer({ ask });
  const phone = await s.pair('Phone');
  const chat = await s.pair('Chat');
  ask.workerId = chat.deviceId;
  return {
    phone,
    chat,
    ask: (body: unknown = { question: '미용실 언제?' }) => s.api('/api/ask', { cookie: phone.cookie, body }),
    next: () => s.api('/api/ask/next', { cookie: chat.cookie }),
    answer: (body: unknown) => s.api('/api/ask/answer', { cookie: chat.cookie, body }),
  };
}
const err = async (r: Response) => [r.status, ((await r.json()) as Json).error];

test('질문은 기다리던 답하는 기기에 전해지고 그 답이 돌아온다', async () => {
  const t = await setup();
  const polling = t.next();
  await new Promise((r) => setTimeout(r, 50));
  const asking = t.ask({ question: ' 미용실 언제? ', history: [{ q: '가', a: '나' }] });
  const job = (await (await polling).json()) as Json;
  assert.equal(job.question, '미용실 언제?');
  assert.deepEqual(job.history, [{ q: '가', a: '나' }]);
  assert.equal((await t.answer({ id: job.id, answer: '3월 5일이에요' })).status, 204);
  const res = await asking;
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { answer: '3월 5일이에요' });
});

test('물어볼 것이 없으면 204, 답하는 동안 온 다른 질문은 429, 답한 뒤에는 다시 된다', async () => {
  const t = await setup();
  assert.equal((await t.next()).status, 204);
  const first = t.ask(); // 방금 확인했으므로 다음 확인 때 가져간다
  const job = (await (await t.next()).json()) as Json;
  assert.deepEqual(await err(await t.ask({ question: '다른 질문' })), [429, 'busy']);
  assert.equal((await t.next()).status, 204, '같은 질문을 두 번 주지 않는다');
  await t.answer({ id: job.id, answer: '답' });
  assert.equal((await first).status, 200);
  const second = t.ask();
  const job2 = (await (await t.next()).json()) as Json;
  assert.notEqual(job2.id, job.id);
  await t.answer({ id: job.id, answer: '늦은 답' }); // 지난 질문의 답은 무시한다
  await t.answer({ id: job2.id, answer: '둘째' });
  assert.deepEqual(await (await second).json(), { answer: '둘째' });
});

test('묻던 기기가 연결이 끊겨 같은 질문을 다시 보내면 하던 답을 이어서 받는다', async () => {
  const t = await setup();
  const ac = new AbortController();
  const body = { question: '미용실 언제?', history: [{ q: '가', a: '나' }] };
  const polling = t.next();
  const lost = fetch(`${s.base}/api/ask`, { method: 'POST', headers: { Cookie: t.phone.cookie, 'X-Todo-Client': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ac.signal }).catch(() => null);
  const job = (await (await polling).json()) as Json;
  ac.abort();
  await lost;
  const again = t.ask(body);
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(await err(await t.ask({ ...body, history: [] })), [429, 'busy'], '다른 질문은 막는다');
  assert.equal((await s.api('/api/ask', { cookie: t.chat.cookie, body })).status, 429, '다른 기기의 같은 질문도 막는다');
  await t.answer({ id: job.id, answer: '답' });
  assert.deepEqual(await (await again).json(), { answer: '답' });
});

test('연결을 끊은 기기에는 질문을 주지 않고 다음 확인 때 준다', async () => {
  const t = await setup({ pollMs: 5000 });
  const ac = new AbortController();
  const dead = fetch(`${s.base}/api/ask/next`, { headers: { Cookie: t.chat.cookie }, signal: ac.signal }).catch(() => null);
  await new Promise((r) => setTimeout(r, 50));
  ac.abort();
  await dead;
  await new Promise((r) => setTimeout(r, 50));
  const asking = t.ask();
  await new Promise((r) => setTimeout(r, 50));
  const job = (await (await t.next()).json()) as Json;
  await t.answer({ id: job.id, answer: '답' });
  assert.equal((await asking).status, 200);
});

test('답하는 쪽의 실패와 시간 초과를 구분해 알려 준다', async () => {
  const t = await setup({ timeoutMs: 400 });
  for (const [error, want] of [['timeout', [504, 'timeout']], ['agent_failed', [502, 'ask_failed']]] as const) {
    const polling = t.next();
    const asking = t.ask();
    const job = (await (await polling).json()) as Json;
    await t.answer({ id: job.id, error });
    assert.deepEqual(await err(await asking), want);
  }
  const polling = t.next();
  const asking = t.ask();
  await polling;
  assert.deepEqual(await err(await asking), [504, 'timeout'], '답이 안 오면 서버가 끊는다');
});

test('답하는 기기가 연결돼 있지 않으면 바로 503, 설정이 없으면 not_configured', async () => {
  const t = await setup();
  assert.deepEqual(await err(await t.ask()), [503, 'offline']);
  await s.close();
  s = await startTestServer({ ask: null });
  const { cookie } = await s.pair();
  assert.deepEqual(await err(await s.api('/api/ask', { cookie, body: { question: 'x' } })), [503, 'not_configured']);
});

test('로그인·CSRF·형식을 검사하고, 지정한 기기만 질문을 가져간다', async () => {
  const t = await setup();
  assert.equal((await s.api('/api/ask', { body: { question: 'x' } })).status, 401);
  assert.equal((await s.api('/api/ask', { cookie: t.phone.cookie, body: { question: 'x' }, csrf: false })).status, 403);
  assert.deepEqual(await err(await t.ask({ question: '가'.repeat(501) })), [400, 'validation']);
  assert.equal((await s.api('/api/ask/next', { cookie: t.phone.cookie })).status, 403);
  assert.equal((await s.api('/api/ask/answer', { cookie: t.phone.cookie, body: { id: 'x', answer: 'x' } })).status, 403);
  assert.deepEqual(await err(await t.answer({ id: 'x', answer: ' ' })), [400, 'validation']);
});
