import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAnswer, parseAsk, recentTurns } from '../ask.ts';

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

test('parseAnswer: 추가 제안을 답에서 떼어 내 검증한 할 일로 만든다', () => {
  const r = parseAnswer(`아래 내용으로 추가할까요?
@@ADD {"title":" 치과 ","date":"2026-12-18","time":"15:00","end":"16:30","location":"춘천","project":"건강","priority":2,"tags":["병원"],"reminders":["1h"]}
@@ADD {"title":"회의","date":"2026-12-21","repeat":{"unit":"week","interval":1,"weekdays":[1]}}`);
  assert.equal(r.text, '아래 내용으로 추가할까요?');
  assert.equal(r.broken, 0);
  assert.deepEqual(r.adds[0], {
    title: '치과', dueDate: '2026-12-18', dueTime: '15:00', durationMin: 90, endDate: null, location: '춘천',
    project: '건강', priority: 2, recurrence: null, reminders: ['1h'], tags: ['병원'],
  });
  assert.deepEqual(r.adds[1]!.recurrence, { unit: 'week', interval: 1, weekdays: [1] });
  assert.equal(r.adds[1]!.priority, 4);
});

test('parseAnswer: 제안이 없으면 그대로, 잘못된 제안은 버리고 센다', () => {
  assert.deepEqual(parseAnswer('기록이 없어요'), { text: '기록이 없어요', adds: [], broken: 0 });
  const bad = ['{', 'null', '[]', '{"title":""}', '{"title":3}', '{"title":"a","date":"내일"}', '{"title":"a","time":"15:00"}', '{"title":"a","date":"2026-12-18","time":"23:00","end":"01:00"}', '{"title":"a","date":"2026-12-18","end":"01:00"}', '{"title":"a","date":"2026-12-18","repeat":{"unit":"week"}}', '{"title":"a","tags":"b"}', '{"title":"a","priority":9}'];
  for (const j of bad) assert.deepEqual(parseAnswer(`답\n@@ADD ${j}`), { text: '답', adds: [], broken: 1 }, j);
});
