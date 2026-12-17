# 대화 기능 중계 프로그램

앱의 `대화` 창에서 한 질문을 Antigravity CLI(`agy`)로 답해요.

```
앱 ──POST /api/ask──> todo 서버 <──GET /api/ask/next── bridge ──> agy -p ──> todo MCP(읽기 전용)
```

- 답하는 컴퓨터가 **먼저** todo 서버에 접속해 질문을 가져가요. 그래서 그 컴퓨터로 들어가는 포트를 열 필요가 없어요.
- 질문은 한 번에 하나, 메모리에만 있어요. `agy` 가 저장한 대화는 답하거나 실패할 때마다 이 계정의 것을 전부 지워요.
- 질문과 검색된 할 일은 Google 로 전송돼요.
- 할 일 추가는 `agy` 가 `@@ADD {json}` 줄로 제안만 하고, 앱에서 사용자가 `추가`를 누르면 앱이 등록해요. `agy` 쪽은 계속 조회 전용이에요.

## 설치

전용 사용자(아래는 `todochat`)로, 다른 권한이 없는 계정에서 하세요.

1. `~/bin/node`(22.18 이상), `~/bin/agy` 를 두고 `agy` 를 한 번 실행해 로그인해요. 데이터 수집은 설정에서 꺼요.
2. 이 저장소의 `mcp/`, `shared/`, `bridge/`, `package.json` 을 `~/todo-app` 에 두고 `todo-admin pair --name Chat` 의 코드로 페어링해요(`mcp/README.md`).
3. `agy` 를 조회 전용으로 제한해요.
   - `bridge/agy/todo-chat.md` → `~/work/.agents/agents/todo-chat.md` : `tools: []` 라서 MCP 도구만 남아요(셸·파일·웹 검색이 사라져요).
   - `bridge/agy/settings.json` → `~/.gemini/antigravity-cli/settings.json` : 같은 것을 권한 규칙으로 한 번 더 막아요.
   - `~/.gemini/config/mcp_config.json` 에 `todo` 서버를 등록하고 env 에 `TODO_MCP_READONLY=1` 을 넣어요. **페어링 토큰 자체는 쓰기도 되므로 꼭 필요해요.**
4. `~/.config/todo-chat/bridge.env` 에 `AGY_MODEL` 등을 적어요. `SSH_CONNECTION=1` 도 넣어요(`agy` 는 SSH 로 접속했을 때만 로그인을 파일에서 읽고, 아니면 키링을 찾다가 "authentication required" 로 실패해요). 그다음 `todo-chat-bridge.service` 를 `systemctl --user enable --now` 해요. 로그아웃해도 돌게 `loginctl enable-linger todochat` 이 필요해요.
5. todo 서버의 `/etc/todo/todo.env` 에 `TODO_ASK_DEVICE=<Chat 기기 ID>` 를 넣고 다시 시작해요(ID 는 `todo-admin devices`).

`agy` 를 업데이트했다면 "이 파일을 읽어 줘", "이 할 일을 지워 줘"가 여전히 거절되는지 확인하세요.

로그: `journalctl --user -u todo-chat-bridge` (질문과 답의 내용은 남기지 않아요)
