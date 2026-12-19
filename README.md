# phuc-chatbot

A private chatbot that runs on your own PC: a web chat, a terminal CLI, a [Mastra](https://mastra.ai) harness for agents, tools and memory, and a local model served by Strata.

## Run it

You need Node.js 22.13 or newer (22.22 or newer avoids npm warnings), and Strata running with a model loaded.

```powershell
npm install
```

```powershell
Copy-Item .env.example .env
```

Open `.env` and set `APP_PASSWORD` and `SESSION_SECRET`. Check that `LLM_BASE_URL` and `LLM_MODEL` match Strata. Then start everything:

```powershell
npm run dev
```

- **Chat:** http://127.0.0.1:3100
- **Mastra Studio**, for trying agents and tools: http://127.0.0.1:4111
- **Terminal:** `npm run cli` in a second window, while `dev` or `start` runs. See [Terminal CLI](docs/10-cli.md).

For everyday use, build once and start the faster production version:

```powershell
npm run build
```

```powershell
npm run start
```

The project is a set of npm workspaces: `web/` (the web app), `cli/` (the terminal app) and `shared/` (logic both use). One `npm install` in the project folder installs all of them.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Harness and web app together, reloading on changes |
| `npm run build` | Production build of both (stop `dev` first) |
| `npm run start` | Runs the production build of both |
| `npm run cli` | The terminal chat (`npm run cli -- "question"` answers once) |
| `npm run typecheck`, `npm run lint` | Code checks |
| `npm run smoke` | Tests the running harness |
| `npm run test:web` | Tests the running web app |

`dev` and `start` also run one part alone, for example `npm run dev:mastra` or `npm run dev:web`.

## Guides

1. [Overview](docs/01-overview.md): how the parts fit together, and the folder map
2. [Request flow](docs/02-request-flow.md): a message from the browser to the model and back
3. [Configuration](docs/03-configuration.md): every setting in `.env`
4. [Adding an agent](docs/04-adding-an-agent.md)
5. [Adding a tool](docs/05-adding-a-tool.md)
6. [Memory and storage](docs/06-memory-and-storage.md)
7. [Model provider](docs/07-model-provider.md): how Strata is connected, and switching models
8. [Web app](docs/08-web-app.md): login, rate limits and interface
9. [Troubleshooting](docs/09-troubleshooting.md)
10. [Terminal CLI](docs/10-cli.md): the `phuc` command, its slash commands and one-shot mode
