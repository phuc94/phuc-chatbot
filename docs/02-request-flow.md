# 2. Request flow

This guide follows one message from the browser to the model and back.

```mermaid
sequenceDiagram
    participant B as Browser
    participant W as Web app
    participant H as Harness
    participant D as mastra.db
    participant S as Strata

    B->>W: POST /api/chat (chat id, message)
    W->>W: check login and rate limit
    W->>S: is the model up?
    W->>H: start a run
    H->>D: load the recent messages
    H->>S: prompt, history, tools, message
    S-->>H: thinking, then a tool call
    H->>H: run the tool
    H->>S: the same, plus the tool result
    S-->>H: the answer, piece by piece
    H-->>W: events as they happen
    W-->>B: simplified events
    H->>D: save question and answer
```

## Step by step

### 1. The browser sends the message

`Composer` (`web/src/components/composer.tsx`) passes the text to `send` in `web/src/components/use-chats.ts`. It shows the question and an empty reply at once, then calls `POST /api/chat` with the chat id and the new message only. Earlier messages are not sent, because the harness has them.

The browser makes the chat id. A new chat starts to exist in the database with its first message.

### 2. The web app checks the request

`web/src/app/api/chat/route.ts` checks these in order:

1. The request comes from this site and has a valid login (`withSession` in `web/src/server/http.ts`).
2. The sender is under the rate limit (`web/src/server/rate-limit.ts`).
3. The chat id is valid, and the message is neither empty nor too long.
4. The chat, if it exists, belongs to the web app (`threadState` in `web/src/server/threads.ts`).
5. Strata answers (`web/src/server/model-health.ts`). If it does not, the user sees "The AI model is offline" and nothing is saved.
6. This chat is not already answering.

### 3. The web app starts a run

`startRun` in `web/src/server/runs.ts` asks the harness for a streamed reply with:

- **a run id**, needed later to stop the reply
- **the thread**, which is the chat id and a title taken from the question
- **the resource**, which is the owner of the chat and always `owner` here

### 4. The harness prepares the prompt

Mastra serves each agent at `/api/agents/<id>/stream`. For the assistant it combines:

- the instructions from `src/mastra/agents/assistant.ts`
- up to 20 recent messages of this thread, from `src/mastra/memory/conversation-memory.ts`
- the descriptions of its tools, from `src/mastra/tools/`
- the new message

It sends this to Strata through `src/mastra/model/local-model.ts`.

### 5. The model may call a tool

The model cannot run code. To use a tool, it replies with the tool's name and input. Mastra checks the input against the tool's `inputSchema`, runs its `execute` function and calls the model again with the result. The model then answers or calls another tool. Mastra stops this loop after five steps unless the agent sets another limit.

### 6. The reply streams back

Mastra sends many detailed events. `pump` in `web/src/server/runs.ts` reduces them to the few that the interface needs (`ChatEvent` in `shared/src/types.ts`):

| Event | Meaning |
| --- | --- |
| `start` | The run has started and can be stopped |
| `reasoning` | A piece of the model's thinking, shown in the collapsed Thinking section |
| `text` | A piece of the answer |
| `tool` | A tool was called |
| `error` | The reply failed, with a message for the user |
| `done` | The end, and whether the user stopped it |

They travel as one JSON object per line. An empty line goes out every 15 seconds, because Cloudflare closes connections that stay silent.

In the browser, `readEvents` (`shared/src/api.ts`) reads the lines and `applyEvent` (`shared/src/chat-state.ts`) adds each one to the reply on screen. The CLI uses the same two functions.

### 7. The harness saves the turn

Mastra saves the question, the thinking, the tool calls and the answer to `mastra_db/mastra.db` when the turn ends.

## When the connection drops

The web app's server reads the reply, and the browser only follows it. If a phone locks or the page reloads, the reply goes on. When the chat is opened again:

1. `GET /api/threads/<id>` returns the saved messages, and the question still being answered as `pending`.
2. `GET /api/threads/<id>/stream` sends everything written so far, then the rest live.

Replies in progress are kept in the web app's memory, so restarting the web app loses the live view. The harness still finishes and saves the reply if it keeps running.

## When the user presses Stop

Closing the connection would not stop the model. The button calls `POST /api/chat/stop`, and `stopRun` asks Mastra to abort the run. That frees the model at once. Text written so far is saved. If the model was still thinking, only the question is saved.

Next: [3. Configuration](03-configuration.md)
