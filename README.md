# phuc-chatbot

A general-assistant chatbot built on [Mastra](https://mastra.ai) and a local LLM served by Strata.

## Run it

You need Node.js 22.13 or newer (22.22 or newer avoids npm engine warnings) and Strata running with a model loaded.

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Open http://localhost:4111 for Mastra Studio, where you can chat with the assistant. The API is under `/api`.

Check that `LLM_BASE_URL` in `.env` matches the port Strata uses, and that `LLM_MODEL` is the id it lists:

```powershell
Invoke-RestMethod http://localhost:8080/v1/models
```

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with Studio and reload on change |
| `npm run smoke` | Checks streaming, memory and tool calling against the running server |
| `npm run typecheck` | Type check |
| `npm run build` | Production build into `.mastra/output` (stop the dev server first) |
| `npm run start` | Runs the production build |

## Settings

| Variable | Meaning |
| --- | --- |
| `LLM_BASE_URL` | OpenAI-compatible base URL, ending in `/v1` |
| `LLM_MODEL` | Model id from `/v1/models` |
| `LLM_API_KEY` | Placeholder unless Strata has a key set |
| `DATABASE_URL` | Chat history database. Relative paths start at the project folder |
| `HOST`, `PORT` | Where the server listens. The API has no login, so keep `HOST` at `127.0.0.1` |

## Layout

```
src/mastra/
  index.ts     registers agents, storage and server settings
  agents/      one file per agent
  tools/       tools that agents can call
  config/      env.ts (settings) and model.ts (the shared local model)
scripts/       smoke test
```

## Add an agent

1. Create `src/mastra/agents/<name>.ts`, using `assistant.ts` as the pattern and `localModel` as the model.
2. Put its tools in `src/mastra/tools/`.
3. Add it to `agents` in `src/mastra/index.ts`.

## Call the assistant

```
POST /api/agents/assistant/stream
{
  "messages": [{ "role": "user", "content": "Hello" }],
  "memory": { "thread": "<conversation id>", "resource": "<user id>" }
}
```

Send only the new message. Mastra loads the last 20 messages of the thread. The reply is a server-sent event stream, and the text is in the `text-delta` events.
