import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isMultiDay, layoutWeekBars } from '../calendar-bars.ts';

const t = (title: string, dueDate: string, endDate: string | null) => ({ title, dueDate, endDate });

test('layoutWeekBars: 겹치는 일정은 다른 줄, 안 겹치면 같은 줄을 쓴다', () => {
  const segs = layoutWeekBars([t('A', '2026-02-03', '2026-02-06'), t('B', '2026-02-05', '2026-02-09'), t('C', '2026-02-07', '2026-02-07')], '2026-02-01');
  assert.deepEqual(segs.map((s) => [s.task.title, s.lane, s.from, s.to, s.continuesAfter]), [['A', 0, '2026-02-03', '2026-02-06', false], ['B', 1, '2026-02-05', '2026-02-07', true]]);
  const after = layoutWeekBars([t('A', '2026-02-03', '2026-02-04'), t('B', '2026-02-05', '2026-02-06')], '2026-02-01');
  assert.deepEqual(after.map((s) => s.lane), [0, 0]);
});

test('layoutWeekBars: 앞 주에서 이어지는 막대와 하루짜리 제외', () => {
  const segs = layoutWeekBars([t('긴', '2026-01-28', '2026-02-03'), t('하루', '2026-02-02', null)], '2026-02-01');
  assert.equal(segs.length, 1);
  assert.deepEqual([segs[0]!.from, segs[0]!.to, segs[0]!.continuesBefore], ['2026-02-01', '2026-02-03', true]);
  assert.ok(!isMultiDay(t('x', '2026-02-02', null)));
});
