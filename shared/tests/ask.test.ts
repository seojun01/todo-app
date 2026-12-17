import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAsk, recentTurns } from '../ask.ts';

test('parseAsk: 질문을 다듬고, 이전 대화가 없으면 빈 목록', () => {
  assert.deepEqual(parseAsk({ question: '  미용실 언제 갔어?  ' }), { question: '미용실 언제 갔어?', history: [] });
  const history = [{ q: '가', a: '나' }];
  assert.deepEqual(parseAsk({ question: 'x', history: [{ ...history[0], extra: 1 }] }), { question: 'x', history });
  assert.ok(parseAsk({ question: '가'.repeat(500) }));
});

test('parseAsk: 비었거나 너무 길거나 모양이 다르면 null', () => {
  const t = { q: '가', a: '나' };
  for (const bad of [null, 'x', {}, { question: ' ' }, { question: 3 }, { question: '가'.repeat(501) }, { question: 'x', history: 'x' }, { question: 'x', history: [t, t, t, t] }, { question: 'x', history: [null] }, { question: 'x', history: [{ q: 'a' }] }, { question: 'x', history: [{ q: '가'.repeat(501), a: '' }] }, { question: 'x', history: [{ q: 'a', a: '가'.repeat(4001) }] }])
    assert.equal(parseAsk(bad), null, JSON.stringify(bad)?.slice(0, 60));
});

test('recentTurns: 마지막 3개만, 긴 답은 잘라서 항상 parseAsk 를 통과한다', () => {
  const turns = ['1', '2', '3', '4'].map((q) => ({ q, a: '😀'.repeat(5000) }));
  const r = recentTurns(turns);
  assert.deepEqual(r.map((t) => t.q), ['2', '3', '4']);
  assert.ok(parseAsk({ question: 'x', history: r }));
});
