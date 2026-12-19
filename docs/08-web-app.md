# 8. Web app

The web app is a Next.js project in `web/` with its own `package.json`. It is one of the project's npm workspaces, so `npm install` in the project folder installs it too. Logic it shares with the CLI (types, the API client, chat state, tool labels, Basalt figures) is in `shared/` and imported as `@phuc/shared/...`.

## Structure

| Folder | Runs | Holds |
| --- | --- | --- |
| `web/src/app/` | On the server | Pages and API routes |
| `web/src/components/` | In the browser | The interface |
| `web/src/server/` | On the server | Login, limits, the link to the harness |
| `shared/src/` (`@phuc/shared`) | Both, and the CLI | Types, id checks, the API client, chat state |

Files in `server/` import `server-only`. The build fails if one of them ends up in browser code.

### Server files

| File | Job |
| --- | --- |
| `harness-client.ts` | The connection to Mastra, the agent id and the owner of the chats |
| `runs.ts` | Replies in progress: start, follow, stop |
| `threads.ts` | List, read and delete saved chats |
| `model-health.ts` | Checks that Strata is up |
| `session.ts` | Password check and login cookie |
| `rate-limit.ts` | Limits per address |
| `http.ts` | Error replies and `withSession` |

### Interface files

| File | Job |
| --- | --- |
| `chat-app.tsx` | The page: puts the pieces below together |
| `use-chats.ts` | All chat state: list, open chats, sending, stopping, reconnecting |
| `chat-api.ts` | The shared API client, set up for the browser |
| `sidebar.tsx` | Chat list, new chat, delete, sign out |
| `message.tsx` | One message, with its Thinking section, tool line and errors |
| `markdown.tsx` | Formatting, code blocks and the copy button |
| `composer.tsx` | The message box, with Send and Stop |
| `login-form.tsx` | The login form |

### API routes

| Route | Does |
| --- | --- |
| `POST /api/login`, `POST /api/logout` | Sign in and out |
| `GET /api/threads` | List chats |
| `GET /api/threads/<id>` | Messages of a chat, and the question being answered |
| `DELETE /api/threads/<id>` | Delete a chat |
| `GET /api/threads/<id>/stream` | Follow a reply that is still being written |
| `POST /api/chat` | Send a message and stream the reply |
| `POST /api/chat/stop` | Stop the reply |
| `POST /api/chat/approve` | Allow or decline a file change or command |
| `POST /api/chat/mode` | Change the permission mode of the reply in progress |

Wrap every new route in `withSession`, as the existing ones are. Login is the only exception.

## Login

There is one user and one password, `APP_PASSWORD`.

- The password check takes the same time for any wrong password, so timing gives nothing away.
- Signing in sets a cookie that lasts 30 days. It is signed with `SESSION_SECRET`, so a changed cookie is refused.
- The cookie is `HttpOnly` (scripts cannot read it) and, in production, `Secure` (sent over HTTPS only). Chrome and Edge also accept it on `127.0.0.1`.
- **Signing out** removes the cookie from that browser. To sign out every device, change `APP_PASSWORD` or `SESSION_SECRET` and restart.
- Changes requested by other websites are refused.

## Rate limits

| What | Limit per address |
| --- | --- |
| Sign-in attempts | 10 in 15 minutes |
| Messages | 20 per minute |

The limits are in `rate-limit.ts`. Counts are kept in memory and reset when the web app restarts.

The address comes from `CF-Connecting-IP`, which Cloudflare sets. Requests made directly on the PC have no such header and share one count. If the app is ever reached another way than through Cloudflare, change `clientIp`, because a visitor could then fake the header.

## Interface

- **Colours** are at the top of `web/src/app/globals.css`, each with a light and a dark value. The app follows the light or dark setting of the device.
- **Below 768 pixels wide** the chat list becomes a menu.
- **Enter** sends on a computer and adds a line on a phone. Shift+Enter always adds a line.
- **Images in replies** are shown as links, so a reply cannot make the browser load something from another website.

Next: [9. Troubleshooting](09-troubleshooting.md)
