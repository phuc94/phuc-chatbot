# 10. Terminal CLI

`phuc` is a chat in the terminal. It talks to the web app's API on port 3100, the same way the browser does, so it sees the same chats, uses the same tools and memory, and asks for the same approvals. Start the servers first (`npm run dev` or `npm run start`), then open a second terminal.

It runs on Windows, macOS and Linux. On Windows, use Windows Terminal rather than the old console window, so colours and boxes show properly.

## Start it

From the project folder:

```powershell
npm run cli
```

To type `phuc` from any folder, link it once:

```powershell
cd cli
npm link
```

`npm unlink -g @phuc/cli` removes the link again.

## Sign-in

The CLI reads `APP_PASSWORD` from the project's `.env`, signs in, and keeps the login cookie in `~/.phuc/cli.json` (30 days, like the browser). Nothing to type.

For a web app on another PC, set `PHUC_URL` (for example `https://chat.example.com`) and `PHUC_PASSWORD`. Without a password the CLI asks for it.

## The chat

| Key | Does |
| --- | --- |
| Enter | Send |
| / | Lists the commands as you type. ↑ ↓ choose, Tab completes, Enter runs, Esc closes |
| ↑ ↓ | Earlier messages and commands |
| Esc | Stop the reply |
| y / n | Allow or decline a file change or command |
| a | Allow it, and switch to Accept edits (for a file edit) or Auto (for anything else) |
| Shift+Tab or Alt+M | Next permission mode (use Alt+M on Windows terminals that send Shift+Tab as a plain Tab) |
| Ctrl+C | Stop the reply; when nothing is running, quit (twice if you have typed something) |

The CLI runs full screen, in the terminal's alternate screen like vim or less. The input bar and status line are always the last rows, and the chat fills the space above them with the newest line just above the input. Notices such as a mode change appear there too. Scroll the chat with the mouse wheel (three lines a notch) or PgUp and PgDn; ↑ and ↓ stay for earlier messages in the input. Because the CLI reads the mouse, select text with Shift+drag. A yellow line shows how many lines are below while you are scrolled up, and sending a message jumps back to the newest line. The layout follows the window when it is resized. When you quit, the terminal goes back to how it was before, with nothing of the chat left on it; use /threads or `-c <id>` to reopen a chat.

Replies are formatted Markdown. Tools show as a line where they ran (`⏺ Searched the web`). Thinking shows as a short tail while the model thinks, then folds into `✻ Thought for N words`.

| Command | Does |
| --- | --- |
| `/new` | Start a new chat |
| `/threads` | Pick a saved chat with the arrow keys. A reply still running, also one started in the browser, is followed live. Press d to delete the chosen chat, then y to confirm or n to keep it |
| `/effort [level]` | Show or set the thinking effort: `none`, `low`, `high`, `xhigh`. Remembered for next time |
| `/mode [mode]` | Show or set the permission mode (below). Remembered for next time |
| `/workspace [dir]` | Show or set the folder for files and commands. `.` is the folder you started in, `default` goes back to `WORKSPACE_DIR` |
| `/basalt` | Show or hide a live line with decode and prompt rates, context use and GPU memory |
| `/thinking` | Show the model's full thinking in new replies, or hide it |
| `/stop` | Stop the reply |
| `/help`, `/exit` | |

## Permission modes

The mode decides who answers when the assistant wants to change a file or run a command. It shows at the start of the status line, and Shift+Tab or Alt+M cycles through the modes, also while a reply is running. The web app has the same choice next to the thinking effort.

| Mode | File edits | Commands, deleting |
| --- | --- | --- |
| `ask` (default) | ask | ask |
| `edits` | allowed | ask |
| `auto` | allowed | allowed |
| `plan` | declined | declined, and the assistant is told to describe its plan instead |

The web server applies the mode, so it keeps working if the terminal disconnects. Modes only matter while `WORKSPACE_APPROVAL` is on (the default).

## One-shot mode

With a question, `phuc` answers once and exits. Piped text is added after the question.

```powershell
npm run cli -- "What is the capital of Vietnam?"
Get-Content notes.txt | phuc "Summarize this in three bullet points"
phuc -e none "Translate to English: xin chào" > out.txt
```

The reply goes to stdout as plain Markdown. Tool lines, errors and the chat id go to stderr, so `> file` saves only the answer. Continue the chat later with `phuc -c <id>`.

File changes and commands follow the permission mode. In `ask` mode, `phuc` asks when you run it from the keyboard, and declines when the input is a pipe, since nobody can answer.

| Option | Does |
| --- | --- |
| `-c, --chat <id>` | Continue a saved chat |
| `-e, --effort <level>` | Thinking effort for this run |
| `-m, --mode <mode>` | Permission mode for this run. With a pipe, `ask` declines everything, so use `edits` or `auto` to let it change files |
| `-w, --workspace <dir>` | Folder for files and commands |
| `--thinking` | Print the thinking to stderr |
| `--url <url>` | Web app address |

## How it is built

| Folder | Holds |
| --- | --- |
| `cli/src/main.tsx` | Options, sign-in, then the chat or one-shot mode |
| `cli/src/app.tsx` | The chat screen: state, keys, slash commands |
| `cli/src/view.tsx` | Messages, thinking, the approval prompt, the Basalt line |
| `cli/src/client.ts` | Sign-in, following a reply across dropped connections, Basalt's stream |
| `cli/src/oneshot.ts` | One-shot mode |
| `cli/src/config.ts` | `.env`, `PHUC_URL`, and what is kept in `~/.phuc/` |
| `shared/src/` | Shared with the web app: types, the API client, `applyEvent`, tool labels, Basalt figures |

The screen is drawn with [Ink](https://github.com/vadimdemedes/ink), which is React for the terminal. Ink draws `<Box>` and `<Text>` instead of HTML, so the CLI and the web app share logic from `shared/` but not components.

`shared/` must not import React, Next.js or Node-only modules, and must not use browser-only globals such as `window`. `npm run lint` checks this (`shared/check-imports.mjs`).

The CLI runs its TypeScript through [tsx](https://tsx.is), so there is no build step.

`/workspace` sends the folder with each message. `web/src/app/api/chat/route.ts` checks that it is a folder on this PC, `runs.ts` passes it to Mastra as `workspaceDir` in the request context, and `workspaceForRequest()` in `src/mastra/workspace/workspace.ts` gives the agent a workspace for that folder.
