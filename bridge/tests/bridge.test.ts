import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAnswer } from '../../shared/ask.ts';
import { AgyTimeout, buildPrompt, parseAgy, runAgy } from '../src/agy.ts';
import { answerNext } from '../src/worker.ts';

const FIXTURE = readFileSync(new URL('./fixtures/agy-output.json', import.meta.url), 'utf8');

test('parseAgy: 답을 꺼내고, 빈 출력·JSON 아님·실패·빈 답은 오류', () => {
  assert.equal(parseAgy(FIXTURE), '마지막 미용실 방문은 2026-03-05이에요(기한 기준).');
  for (const bad of ['', 'not json', 'null', '{"status":"ERROR","response":"x"}', '{"status":"SUCCESS","response":" \\n"}', '{"status":"SUCCESS"}']) assert.throws(() => parseAgy(bad), Error, bad);
});

test('buildPrompt: 한국 시간의 오늘과 요일, 이전 대화, 질문이 들어간다', () => {
  const p = buildPrompt({ question: '그럼 그 전은?', history: [{ q: '미용실?', a: '3월 5일' }] }, new Date('2026-12-16T23:00:00Z'));
  assert.match(p, /2026-12-17 \(목\)/);
  assert.match(p, /미용실\?/);
  assert.match(p, /3월 5일/);
  assert.ok(p.endsWith('질문: 그럼 그 전은?'));
  assert.match(p, /@@ADD \{/);
});

const STORED = ['conversations/x.db', 'brain/x/transcript.jsonl', 'conversation_summaries.db', 'jetbox_summaries_proto.pb'];

/** 가짜 agy: 인자를 기록하고, 진짜처럼 대화를 저장한 뒤, 정해진 일을 한다 */
function fakeAgy(body: string) {
  const dir = mkdtempSync(join(tmpdir(), 'agy-'));
  const bin = join(dir, 'agy');
  for (const f of [...STORED, 'settings.json']) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), 'x');
  }
  writeFileSync(bin, `#!/bin/sh\nprintf '%s\\n' "$@" >> "${dir}/args"\n${body}\n`);
  chmodSync(bin, 0o755);
  return {
    opts: { bin, cwd: dir, dataDir: dir, model: 'm1', timeoutMs: 5000 },
    dir,
    args: () => readFileSync(join(dir, 'args'), 'utf8'),
    assertForgotten: () => {
      for (const f of STORED) assert.ok(!existsSync(join(dir, f)), f);
      assert.ok(existsSync(join(dir, 'settings.json')), '설정은 남긴다');
    },
  };
}

test('buildPrompt: 지시문의 예시는 앱이 실제로 읽을 수 있다', () => {
  const examples = buildPrompt({ question: 'x', history: [] }, new Date()).split('\n').filter((l) => l.startsWith('@@ADD'));
  assert.equal(examples.length, 2);
  const r = parseAnswer(examples.join('\n'));
  assert.deepEqual([r.adds.length, r.broken], [2, 0]);
});

test('runAgy: 셸을 거치지 않고 넘기고, 답한 뒤 저장된 대화를 지운다', async () => {
  const f = fakeAgy(`cat "${fileURLToPath(new URL('./fixtures/agy-output.json', import.meta.url))}"`);
  const evil = '질문 $(touch pwned) `id` "; ls';
  assert.match(await runAgy(f.opts, evil), /2026-03-05/);
  assert.ok(f.args().includes(evil));
  assert.match(f.args(), /--agent\ntodo-chat\n/);
  assert.match(f.args(), /--model\nm1\n/);
  assert.ok(!existsSync(join(f.dir, 'pwned')));
  f.assertForgotten();
});

test('runAgy: 오래 걸리면 AgyTimeout, 실패 종료는 오류이고, 그때도 저장된 대화를 지운다', async () => {
  const slow = fakeAgy('exec sleep 10');
  await assert.rejects(runAgy({ ...slow.opts, timeoutMs: 200 }, 'x'), AgyTimeout);
  slow.assertForgotten();
  const bad = fakeAgy('echo boom >&2; exit 3');
  await assert.rejects(runAgy(bad.opts, 'x'), (e: Error) => !(e instanceof AgyTimeout));
  bad.assertForgotten();
});

test('answerNext: 질문이 있으면 답을, 실패하면 이유를 올리고, 없으면 아무것도 안 한다', async () => {
  const sent: unknown[] = [];
  const client = (job: unknown) => ({ nextQuestion: async () => job as never, sendAnswer: async (b: unknown) => void sent.push(b) });
  const job = { id: 'j1', question: '미용실?', history: [] };
  const log = () => undefined;
  await answerNext(client(job), async (p) => `답(${p.includes('미용실?')})`, log);
  await answerNext(client(job), async () => Promise.reject(new AgyTimeout()), log);
  await answerNext(client(job), async () => Promise.reject(new Error('비밀 내용')), log);
  await answerNext(client(null), async () => assert.fail('부르면 안 된다'), log);
  assert.deepEqual(sent, [{ id: 'j1', answer: '답(true)' }, { id: 'j1', error: 'timeout' }, { id: 'j1', error: 'agent_failed' }]);
});
