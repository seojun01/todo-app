import { test } from 'node:test';
import assert from 'node:assert/strict';
import { askQuestion } from '../../src/ask.ts';

const reply = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status });

test('askQuestion: 최근 대화 3개와 CSRF 헤더를 붙여 묻고 답을 돌려준다', async () => {
  let seen: { url: string; init: RequestInit } | undefined;
  const turns = ['1', '2', '3', '4'].map((q) => ({ q, a: 'x'.repeat(5000) }));
  const r = await askQuestion('미용실 언제?', turns, async (url, init) => {
    seen = { url: String(url), init: init! };
    return new Response(JSON.stringify({ answer: '3월 5일' }));
  });
  assert.deepEqual(r, { ok: true, answer: '3월 5일' });
  assert.equal(seen!.url, '/api/ask');
  assert.equal(seen!.init.method, 'POST');
  assert.equal(new Headers(seen!.init.headers).get('X-Todo-Client'), '1');
  const body = JSON.parse(String(seen!.init.body));
  assert.equal(body.question, '미용실 언제?');
  assert.deepEqual(body.history.map((t: { q: string; a: string }) => [t.q, t.a.length]), [['2', 4000], ['3', 4000], ['4', 4000]]);
});

test('askQuestion: 서버가 준 이유를 그대로, 연결이 안 되면 안내를 돌려준다', async () => {
  assert.deepEqual(await askQuestion('x', [], reply(429, { error: 'busy', message: '앞 질문에 답하는 중이에요' })), { ok: false, message: '앞 질문에 답하는 중이에요' });
  assert.deepEqual(await askQuestion('x', [], async () => new Response('<html>', { status: 502 })), { ok: false, message: '답을 가져오지 못했어요' });
  const offline = await askQuestion('x', [], async () => Promise.reject(new TypeError('fetch failed')));
  assert.equal(offline.ok, false);
  assert.match((offline as { message: string }).message, /서버에 연결해야 해요/);
});
