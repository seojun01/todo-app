import type { AskJob, AskResult } from '../../shared/ask.ts';
import { AgyTimeout, buildPrompt } from './agy.ts';

export interface AskClient {
  nextQuestion(): Promise<AskJob | null>;
  sendAnswer(body: { id: string } & AskResult): Promise<void>;
}

/** 질문 하나를 기다렸다가 답한다. 질문과 답의 내용은 로그에 남기지 않는다. */
export async function answerNext(client: AskClient, agy: (prompt: string) => Promise<string>, log: (line: string) => void = console.log): Promise<void> {
  const job = await client.nextQuestion();
  if (!job) return;
  const started = Date.now();
  let result: AskResult;
  try {
    result = { answer: await agy(buildPrompt(job, new Date())) };
  } catch (err) {
    result = { error: err instanceof AgyTimeout ? 'timeout' : 'agent_failed' };
    log(`[bridge] ${(err as Error).message}`);
  }
  await client.sendAnswer({ id: job.id, ...result });
  log(`[bridge] ${'answer' in result ? '답함' : result.error} ${Math.round((Date.now() - started) / 1000)}초`);
}
