// 대화 기능: 앱 → 서버 → 중계 프로그램(bridge/)이 주고받는 질문의 모양과 검증.
import { INBOX_ID, isValidTime, normalizeLocation, normalizeTags, toMinutes, validateTask, type Task } from './task.ts';

/** 앞서 주고받은 질문과 답 한 쌍 */
export interface Turn {
  q: string;
  a: string;
}

export interface Ask {
  question: string;
  history: Turn[];
}

/** 답하는 기기가 가져가는 질문 */
export interface AskJob extends Ask {
  id: string;
}

export type AskResult = { answer: string } | { error: 'timeout' | 'agent_failed' };

export const MAX_QUESTION = 500;
export const MAX_ANSWER = 4000;
export const MAX_TURNS = 3;

const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;

/** 올바른 질문이면 다듬어서, 아니면 null */
export function parseAsk(body: unknown): Ask | null {
  const b = body as { question?: unknown; history?: unknown } | null;
  const question = typeof b?.question === 'string' ? b.question.trim() : '';
  if (question === '' || question.length > MAX_QUESTION) return null;
  const history = b!.history ?? [];
  if (!Array.isArray(history) || history.length > MAX_TURNS) return null;
  if (!history.every((t: Partial<Turn> | null) => isText(t?.q, MAX_QUESTION) && isText(t?.a, MAX_ANSWER))) return null;
  return { question, history: history.map((t: Turn) => ({ q: t.q, a: t.a })) };
}

/** 이어 묻기에 함께 보낼 최근 대화 */
export const recentTurns = (turns: readonly Turn[]): Turn[] => turns.slice(-MAX_TURNS).map((t) => ({ q: t.q, a: t.a.slice(0, MAX_ANSWER) }));

/** AI 가 추가하자고 제안한 할 일. 사용자가 카드에서 "추가"를 눌러야 앱이 만든다 (AI 쪽에는 쓰기 권한이 없다) */
export type NewTask = Required<Pick<Task, 'title' | 'dueDate' | 'dueTime' | 'durationMin' | 'endDate' | 'location' | 'priority' | 'recurrence' | 'reminders' | 'tags'>> & {
  /** 프로젝트 이름 */
  project: string | null;
};

const ADD_LINE = /^\s*@@ADD\s+(.*)$/;

function toNewTask(json: string): NewTask | null {
  let j: Record<string, unknown> | null;
  try {
    j = JSON.parse(json) as Record<string, unknown> | null;
  } catch {
    return null;
  }
  if (typeof j?.title !== 'string') return null;
  const list = (v: unknown) => (v ?? []) as string[];
  if (!Array.isArray(list(j.tags)) || !Array.isArray(list(j.reminders))) return null;
  if (j.location != null && typeof j.location !== 'string') return null;
  if (j.end != null && !(isValidTime(j.time) && isValidTime(j.end))) return null;
  const task = {
    title: j.title.trim(),
    dueDate: j.date ?? null,
    dueTime: j.time ?? null,
    durationMin: j.end != null ? toMinutes(j.end as string) - toMinutes(j.time as string) : null,
    endDate: j.endDate ?? null,
    location: normalizeLocation(j.location as string | null | undefined),
    priority: j.priority ?? 4,
    recurrence: j.repeat ?? null,
    reminders: list(j.reminders),
    tags: normalizeTags(list(j.tags)),
  } as Omit<NewTask, 'project'>;
  // 나머지 칸만 채워 저장할 때와 같은 규칙으로 검증한다
  const errors = validateTask({ ...task, id: '00000000-0000-4000-8000-000000000000', projectId: INBOX_ID, done: false, createdAt: '2000-01-01T00:00:00Z', deleted: false, version: '-', updatedBy: '-' });
  return errors.length > 0 ? null : { ...task, project: typeof j.project === 'string' ? j.project : null };
}

/** 답에서 "@@ADD {json}" 줄을 떼어 낸다. broken: 내용이 잘못되어 버린 제안의 수 */
export function parseAnswer(answer: string): { text: string; adds: NewTask[]; broken: number } {
  const text: string[] = [];
  const adds: NewTask[] = [];
  let broken = 0;
  for (const line of answer.split('\n')) {
    const json = ADD_LINE.exec(line)?.[1];
    if (json === undefined) {
      text.push(line);
      continue;
    }
    const task = toNewTask(json);
    if (task) adds.push(task);
    else broken++;
  }
  return { text: text.join('\n').trim(), adds, broken };
}
