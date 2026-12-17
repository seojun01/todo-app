// 대화 기능. 앱의 질문(POST /api/ask)을 답하는 기기(bridge/, 격리된 VM)가 가져가서(GET /api/ask/next) 답을 올린다(POST /api/ask/answer).
// 그 VM 으로 들어가는 길을 열지 않으려고 VM 쪽에서 물어 온다. 질문은 한 번에 하나이고 메모리에만 있다.
import { randomUUID } from 'node:crypto';
import { parseAsk, type AskJob, type AskResult } from '../../shared/ask.ts';
import type { AuthedRoute } from './api.ts';
import type { Device } from './auth.ts';
import { HttpError, readJson, sendJson, sendNoContent } from './http.ts';

export interface AskConfig {
  /** 질문을 가져갈 수 있는 기기 (todo-admin devices 의 ID) */
  workerId: string;
  /** 답을 기다리는 최대 시간. 답하는 쪽의 제한(60초)보다 길어야 한다 */
  timeoutMs?: number;
  /** 질문이 없을 때 /next 를 붙잡아 두는 시간. 부르는 쪽의 제한(mcp/src/client.ts, 15초)보다 짧아야 한다 */
  pollMs?: number;
  /** 마지막 확인 뒤 이 시간이 지나면 답하는 기기가 꺼진 것으로 본다 */
  graceMs?: number;
}

export function askConfigFromEnv(env: NodeJS.ProcessEnv = process.env): AskConfig | null {
  const workerId = env.TODO_ASK_DEVICE?.trim();
  return workerId ? { workerId } : null;
}

export function createAskRoutes(config: AskConfig | null): AuthedRoute[] {
  let current: { job: AskJob; key: string; taken: boolean; result: Promise<AskResult>; finish: (r: AskResult) => void } | null = null;
  /** 질문을 기다리는 /next 요청을 깨운다 */
  let wake: (() => void) | null = null;
  let lastSeen = -Infinity;

  const requireConfig = (): AskConfig => {
    if (!config) throw new HttpError(503, 'not_configured', '대화 기능이 설정되지 않았어요');
    return config;
  };
  const requireWorker = (device: Device): AskConfig => {
    const c = requireConfig();
    if (device.id !== c.workerId) throw new HttpError(403, 'forbidden', '질문에 답하는 기기가 아니에요');
    lastSeen = Date.now();
    return c;
  };

  return [
    {
      method: 'POST',
      path: '/api/ask',
      async handle(req, res, _url, device) {
        const c = requireConfig();
        const ask = parseAsk(await readJson(req));
        if (!ask) throw new HttpError(400, 'validation', '질문은 1~500자로 써 주세요');
        // 폰이 답을 기다리다 연결이 끊기면 같은 질문을 다시 보낸다. 그때는 하던 답을 이어서 기다린다
        const key = JSON.stringify([device.id, ask]);
        if (current && current.key !== key) throw new HttpError(429, 'busy', '앞 질문에 답하는 중이에요. 잠시 뒤에 다시 물어봐 주세요');
        if (!current) {
          if (!wake && Date.now() - lastSeen > (c.graceMs ?? 15_000)) throw new HttpError(503, 'offline', '답하는 프로그램이 연결돼 있지 않아요');
          let resolve!: (r: AskResult) => void;
          const result = new Promise<AskResult>((r) => (resolve = r));
          const finish = (r: AskResult) => {
            clearTimeout(timer);
            current = null;
            resolve(r);
          };
          const timer = setTimeout(() => finish({ error: 'timeout' }), c.timeoutMs ?? 75_000);
          timer.unref();
          current = { job: { id: randomUUID(), ...ask }, key, taken: false, result, finish };
          wake?.();
        }
        const result = await current.result;
        if ('answer' in result) return sendJson(res, 200, result);
        if (result.error === 'timeout') throw new HttpError(504, 'timeout', '답이 너무 오래 걸려요. 다시 물어봐 주세요');
        throw new HttpError(502, 'ask_failed', '답을 가져오지 못했어요');
      },
    },
    {
      method: 'GET',
      path: '/api/ask/next',
      async handle(_req, res, _url, device) {
        const c = requireWorker(device);
        if (!current || current.taken) {
          await new Promise<void>((resolve) => {
            const done = () => {
              clearTimeout(timer);
              if (wake === done) wake = null;
              resolve();
            };
            const timer = setTimeout(done, c.pollMs ?? 10_000);
            timer.unref();
            res.once('close', done);
            wake?.(); // 앞서 기다리던 요청은 돌려보낸다
            wake = done;
          });
          if (res.destroyed) return; // 그 사이 연결이 끊겼다: 질문은 다음 확인 때 준다
          lastSeen = Date.now();
        }
        if (!current || current.taken) return sendNoContent(res);
        current.taken = true;
        sendJson(res, 200, current.job);
      },
    },
    {
      method: 'POST',
      path: '/api/ask/answer',
      async handle(req, res, _url, device) {
        requireWorker(device);
        const b = await readJson<{ id?: unknown; answer?: unknown; error?: unknown } | null>(req);
        let result: AskResult;
        if (typeof b?.answer === 'string' && b.answer.trim() !== '') result = { answer: b.answer };
        else if (b?.error === 'timeout' || b?.error === 'agent_failed') result = { error: b.error };
        else throw new HttpError(400, 'validation', 'answer 나 error 가 필요해요');
        if (current && current.job.id === b?.id) current.finish(result); // 이미 시간이 지난 질문의 답은 버린다
        sendNoContent(res);
      },
    },
  ];
}
