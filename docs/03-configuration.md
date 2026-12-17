# 3. Configuration

All settings are in one file, `.env` in the project folder. Both programs read it when they start, so **restart after a change**.

`.env` holds secrets and is ignored by git. `.env.example` is the version in git. When you add a setting, add it to both.

## Model

| Variable | Required | Meaning |
| --- | --- | --- |
| `LLM_BASE_URL` | Yes | Base address of the OpenAI-compatible API, ending in `/v1`. Not the full `/chat/completions` address |
| `LLM_MODEL` | Yes | Model id, exactly as the server lists it |
| `LLM_API_KEY` | No | Only if Strata has a key set. Any placeholder works otherwise |

To see the model id:

```powershell
(Invoke-RestMethod http://localhost:8080/v1/models).data.id
```

## Harness

| Variable | Required | Default | Meaning |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | | Database file. A path starting with `file:./` is relative to the project folder |
| `HOST` | No | `127.0.0.1` | Address the Mastra API listens on. Keep it: the API has no login |
| `PORT` | No | `4111` | Port of the Mastra API |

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
