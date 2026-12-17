// 며칠에 걸친 일정을 한 주(일~토) 안의 가로 막대로 배치한다: 같은 일정은 그 주의 모든 칸에서 같은 줄(lane)에 놓인다.
import { addDays } from './calendar.ts';
import type { CalendarDate } from './calendar.ts';
import { lastDateOf, type Task } from './task.ts';

/** 며칠에 걸친 일정인가 (하루짜리·기한 없음은 막대로 그리지 않는다) */
export const isMultiDay = (t: Pick<Task, 'dueDate' | 'endDate'>): boolean => t.dueDate !== null && t.endDate != null && t.endDate > t.dueDate;

export interface BarSegment<T> {
  task: T;
  lane: number;
  /** 이 주 안에서 막대가 시작하는 날·끝나는 날 (양 끝 포함) */
  from: CalendarDate;
  to: CalendarDate;
  /** 막대가 이 주보다 앞에서 시작했나·뒤에서 끝나나 (이어지는 모양으로 그린다) */
  continuesBefore: boolean;
  continuesAfter: boolean;
}

/** weekStart(일요일)부터 7일에 걸치는 여러 날 일정을 줄에 배치한다. 먼저 시작하고 긴 것이 위 줄. */
export function layoutWeekBars<T extends Pick<Task, 'dueDate' | 'endDate' | 'title'>>(tasks: readonly T[], weekStart: CalendarDate): BarSegment<T>[] {
  const weekEnd = addDays(weekStart, 6);
  const inWeek = tasks.filter((t) => isMultiDay(t) && t.dueDate! <= weekEnd && lastDateOf(t)! >= weekStart);
  inWeek.sort((a, b) => (a.dueDate! < b.dueDate! ? -1 : a.dueDate! > b.dueDate! ? 1 : a.endDate! > b.endDate! ? -1 : a.endDate! < b.endDate! ? 1 : a.title.localeCompare(b.title)));
  const laneEnds: CalendarDate[] = []; // 줄마다 마지막으로 놓인 막대의 끝 날
  return inWeek.map((task) => {
    const from = task.dueDate! < weekStart ? weekStart : task.dueDate!;
    const to = task.endDate! > weekEnd ? weekEnd : task.endDate!;
    let lane = laneEnds.findIndex((end) => end < from);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = to;
    return { task, lane, from, to, continuesBefore: task.dueDate! < weekStart, continuesAfter: task.endDate! > weekEnd };
  });
}
