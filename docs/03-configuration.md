# 3. Configuration

All settings are in one file, `.env` in the project folder. Both programs read it when they start, so **restart after a change**.

`.env` holds secrets and is ignored by git. `.env.example` is the version in git. When you add a setting, add it to both.

## Model

| Variable | Required | Meaning |
| --- | --- | --- |
| `LLM_BASE_URL` | Yes | Base address of the OpenAI-compatible API, ending in `/v1`. Not the full `/chat/completions` address |
| `LLM_MODEL` | Yes | Model id, exactly as the server lists it |
| `LLM_API_KEY` | No | Only if Strata has a key set. Any placeholder works otherwise |
| `BASALT_URL` | No | Basalt's address for the console page at `/basalt` (for example `http://127.0.0.1:8080`). Empty uses `LLM_BASE_URL` without its `/v1` |

To see the model id:

```powershell
(Invoke-RestMethod http://localhost:8080/v1/models).data.id
```

## Harness

| Variable | Required | Default | Meaning |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | | Database file, `file:./mastra_db/mastra.db` in `.env.example`. A path starting with `file:./` is relative to the project folder, and its folder is created at start |
| `HOST` | No | `127.0.0.1` | Address the Mastra API listens on. Keep it: the API has no login |
| `PORT` | No | `4111` | Port of the Mastra API |

## Web tools

The assistant can read web pages and use a browser without any setting. Web search needs one provider.

| Variable | Required | Default | Meaning |
| --- | --- | --- | --- |
| `TAVILY_API_KEY` | No | | Key from [tavily.com](https://tavily.com). Built for AI agents, free monthly credit |
| `BRAVE_API_KEY` | No | | Key from [Brave Search API](https://brave.com/search/api), free monthly credit |
| `SEARXNG_URL` | No | | Address of your own [SearXNG](https://docs.searxng.org) server, e.g. `http://localhost:8888`. No key. Enable `json` under `search.formats` in its `settings.yml` |
| `BROWSER_EXECUTABLE_PATH` | No | | Chrome or Edge to use for the browser tools |
| `BROWSER_HEADLESS` | No | `true` | `false` shows the browser window, to watch what the assistant does |

If several search settings are filled, the first one in the table is used. Without any, the assistant has no search tool, but it can still open a search site in the browser.

Without `BROWSER_EXECUTABLE_PATH`, the browser tools use Playwright's Chromium if you installed it (`npx playwright install chromium`), otherwise the Chrome or Edge already on this PC.

The web tools only open public internet addresses. They refuse this PC (`localhost`, `127.0.0.1`) and the local network, so a web page cannot make the assistant read the harness API or your router. The check is in `src/mastra/tools/web-safety.ts`.

## Code workspace

The assistant can read, write and run code in one folder.

| Variable | Required | Default | Meaning |
| --- | --- | --- | --- |
| `WORKSPACE_DIR` | No | `workspace` | The folder it works in. A relative path starts at the project folder. Point it at a project to work on that project |
| `WORKSPACE_APPROVAL` | No | `true` | `false` lets it write files and run commands without asking. Only for a folder you could lose |

Reading, listing and searching files run freely. Writing, editing, deleting and running a command show a card in the chat with exactly what would happen, and wait for **Allow** or **Decline**. Stopping the reply also declines. The permission mode next to the message box (and `/mode` in the CLI) can answer instead: accept file edits, allow everything, or plan without changing anything. See [10. Terminal CLI](10-cli.md#permission-modes).

The CLI can point one session at another folder with `/workspace <dir>` or `phuc -w <dir>`, without changing `WORKSPACE_DIR` or restarting. The web server checks that the folder exists on this PC, and the same approvals apply there. See [10. Terminal CLI](10-cli.md).

The file tools cannot leave the folder. Commands run on this PC with your rights, through Git Bash if [Git for Windows](https://git-scm.com/download/win) is installed, otherwise `cmd.exe`. A command you allow can reach anything you can, so read it before you allow it. Commands get only the basic system variables, not the settings in `.env`.

The set-up is in `src/mastra/workspace/workspace.ts`.

## Web app

| Variable | Required | Default | Meaning |
| --- | --- | --- | --- |
| `MASTRA_URL` | No | `http://127.0.0.1:4111` | Where the web app finds the Mastra API. Change it together with `PORT` |
| `APP_PASSWORD` | Yes | | The login password, at least 12 characters. Changing it signs every device out |
| `SESSION_SECRET` | Yes | | Signs the login cookie, at least 32 characters. Changing it signs every device out |

Nobody can sign in until both `APP_PASSWORD` and `SESSION_SECRET` are long enough. The login page says so.

To create a `SESSION_SECRET`:

```powershell
node -e "console.log(crypto.randomBytes(32).toString('hex'))"
```

If the password contains `#`, spaces or quotes, put it in single quotes: `APP_PASSWORD='my #1 password'`.

The web app's own port, 3100, is set in the `dev` and `start` scripts in `web/package.json`.

## Where settings are read

- **Harness:** `src/mastra/config/env.ts`. It stops the start with a clear message if a required value is missing.
- **Web app:** `web/next.config.ts` loads the shared `.env`. The values are used in `web/src/server/` and are never sent to the browser.

A variable already set in the terminal wins over `.env` in the web app. That helps when testing with a temporary value.

Next: [4. Adding an agent](04-adding-an-agent.md)
