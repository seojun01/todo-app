// 중계 프로그램: 홈서버에서 질문을 가져와 agy 로 답한다. 설치: bridge/README.md
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { TodoClient } from '../../mcp/src/client.ts';
import { credentialsPath, loadCredentials } from '../../mcp/src/credentials.ts';
import { runAgy } from './agy.ts';
import { answerNext } from './worker.ts';

const creds = loadCredentials(credentialsPath());
if (!creds) {
  console.error('[bridge] 홈서버에 등록되지 않았어요. mcp/README.md 의 "설치"를 보세요');
  process.exit(1);
}
const client = new TodoClient(creds);
const agy = {
  bin: process.env.AGY_BIN ?? join(homedir(), 'bin', 'agy'),
  cwd: process.env.AGY_CWD ?? join(homedir(), 'work'),
  dataDir: join(homedir(), '.gemini', 'antigravity-cli'),
  model: process.env.AGY_MODEL,
  timeoutMs: 60_000,
};
console.log(`[bridge] 시작: ${creds.url}`);
let failing = false;
for (;;) {
  try {
    await answerNext(client, (prompt) => runAgy(agy, prompt));
    if (failing) console.log('[bridge] 다시 연결됐어요');
    failing = false;
  } catch (err) {
    if (!failing) console.error('[bridge]', (err as Error).message); // 서버가 꺼진 동안 같은 줄을 반복해 남기지 않는다
    failing = true;
    await sleep(5000);
  }
}
