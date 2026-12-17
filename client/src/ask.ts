// 대화 기능의 서버 호출. 오프라인에서는 되지 않는다 (답은 홈서버 쪽에서 만든다).
import { recentTurns, type Turn } from '../../shared/ask.ts';

export type AskReply = { ok: true; answer: string } | { ok: false; message: string };

export async function askQuestion(question: string, turns: readonly Turn[], fetchFn: typeof fetch = fetch): Promise<AskReply> {
  let res: Response;
  try {
    res = await fetchFn('/api/ask', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Todo-Client': '1' },
      body: JSON.stringify({ question, history: recentTurns(turns) }),
    });
  } catch {
    return { ok: false, message: '서버에 연결해야 해요. 집 Wi-Fi나 WireGuard를 확인해 주세요' };
  }
  const body = (await res.json().catch(() => null)) as { answer?: unknown; message?: unknown } | null;
  if (res.ok && typeof body?.answer === 'string') return { ok: true, answer: body.answer };
  return { ok: false, message: typeof body?.message === 'string' ? body.message : '답을 가져오지 못했어요' };
}
