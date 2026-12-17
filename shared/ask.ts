// 대화 기능: 앱 → 서버 → 중계 프로그램(bridge/)이 주고받는 질문의 모양과 검증.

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
