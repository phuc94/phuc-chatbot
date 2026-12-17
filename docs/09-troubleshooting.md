# 9. Troubleshooting

Start with the terminal that runs `npm run dev` or `npm run start`. Lines marked `[mastra]` come from the harness and lines marked `[web]` from the web app.

Then check each part by itself:

```powershell
Invoke-RestMethod http://localhost:8080/v1/models
```

```powershell
Invoke-RestMethod http://127.0.0.1:4111/api/agents
```

```powershell
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:3100/login
```

The first one that fails is the part to look at.

## Messages in the app

| Message | Cause | Fix |
| --- | --- | --- |
| The AI model is offline | Strata is not running, or runs on another port | Start Strata. Compare its port with `LLM_BASE_URL` in `.env` |
| The chat server is not responding | The harness is not running, or `MASTRA_URL` is wrong | Look at the `[mastra]` lines. Check that `MASTRA_URL` has the same port as `PORT` |
| Login is not set up | `APP_PASSWORD` or `SESSION_SECRET` is missing or too short | See [3. Configuration](03-configuration.md), then restart |
| Too many attempts | A rate limit was reached | Wait, or restart the web app |
| Something went wrong while answering | The model failed although Strata is up | Read the error in the `[web]` lines. Check that `LLM_MODEL` is the loaded model |
| This chat is still answering | Another tab or device is waiting for a reply in this chat | Wait, or open the chat there and press Stop |

## Starting

**"Missing environment variable …"** Copy `.env.example` to `.env` and fill it in.

**"Address already in use" (`EADDRINUSE`).** A server is still running, often an earlier one whose window was closed. Find out what uses the port:

```powershell
Get-NetTCPConnection -State Listen -LocalPort 3100,4111 | ForEach-Object { Get-Process -Id $_.OwningProcess }
```

If it is an old `node` process of this project, stop it with `Stop-Process -Id <id>`.

**The build says a server is still active.** Stop `npm run dev` first. Both use the `.mastra` folder.

**npm shows `EBADENGINE` warnings.** Some packages ask for a newer Node.js. Version 22.22 or later removes the warnings.

## Chatting

**Replies are slow to start.** The model reads the whole prompt first. Long chats take longer, so start a new one for a new subject. `lastMessages` in `src/mastra/memory/conversation-memory.ts` limits how much it reads.

**It forgot something.** The model sees the last 20 messages of the same chat only. See [6. Memory and storage](06-memory-and-storage.md).

**It does not use a tool.** Make the tool's `description` say clearly when to use it, and mention the tool in the agent's instructions.

**A new agent or tool does not appear.** Check that it is listed in `index.ts` of its folder.

**Signing in works, but the login page comes back.** In production the cookie needs HTTPS or `127.0.0.1` in Chrome or Edge. Other browsers may refuse it on a plain `http://` address.

## Tests

With the servers running and Strata up:

| Command | Checks |
| --- | --- |
| `npm run smoke` | The harness alone: streaming, memory, tool calling |
| `npm run test:web` | The web app: login, streaming, reconnecting, stopping, deleting |

`test:web` signs in with the password from `.env` and deletes the chats it makes. It uses a few of the sign-in attempts, so running it many times in a row reaches the limit.

`smoke` leaves its test chats in the database under their own owner, so they do not show up in the web app.

Back to the [README](../README.md)
