# 1. Overview

The project is a private chatbot that runs on one PC. It has two programs of its own and uses a third:

- **The harness** (`src/mastra/`) is the AI part, built with [Mastra](https://mastra.ai). It holds the agents, their tools, their memory and the connection to the model.
- **The web app** (`web/`) is the part people see, built with Next.js. It handles login, shows the chat and passes messages to the harness.
- **Strata** runs the language model on the same PC. It is installed separately.

```mermaid
flowchart LR
    Browser["Browser<br/>phone or computer"]

    subgraph PC["This PC"]
        Web["Web app<br/>Next.js, port 3100<br/>login and interface"]
        Harness["Harness<br/>Mastra, port 4111<br/>agents, tools, memory"]
        DB[("mastra_db/mastra.db<br/>saved chats")]
        Strata["Strata, port 8080<br/>language model"]
    end

    Browser -->|"login cookie"| Web
    Web -->|"agent and memory API"| Harness
    Web -.->|"is the model up?"| Strata
    Harness --> DB
    Harness -->|"OpenAI-compatible API"| Strata
```

Both servers listen on `127.0.0.1`, so only this PC can reach them. The harness has no login of its own. The web app is its only client, and the web app is where people sign in. Other websites open in a browser on this PC cannot read the harness either (`cors: false` in `server-config.ts`).

## Folder map

```
phuc-chatbot/
├── src/mastra/                  THE HARNESS
│   ├── index.ts                 entry point, puts the parts below together
│   ├── agents/
│   │   ├── index.ts             agent registry
│   │   └── assistant.ts         the general assistant: its prompt, tools and memory
│   ├── tools/
│   │   ├── index.ts             tool registry, grouped into sets
│   │   ├── current-time.ts      tells the model the date and time
│   │   ├── web-search.ts        searches the web (Tavily, Brave or SearXNG)
│   │   ├── read-web-page.ts     reads a page as clean text
│   │   └── web-safety.ts        keeps web access off this PC and the local network
│   ├── browser/browser.ts       a Chrome the agent can drive (open, click, type, read)
│   ├── workspace/workspace.ts   the folder where the agent reads, edits and runs code
│   ├── model/local-model.ts     the connection to Strata
│   ├── memory/conversation-memory.ts   how much an agent remembers
│   ├── storage/storage.ts       the database file
│   ├── server/server-config.ts  the address the API listens on
│   └── config/env.ts            reads and checks the settings
│
├── web/src/                     THE WEB APP
│   ├── app/                     pages and API routes (the folder path is the URL)
│   ├── components/              the interface, runs in the browser
│   └── server/                  login, limits and the link to the harness, never sent to the browser
│
├── cli/                         THE TERMINAL APP (the phuc command), see 10-cli.md
├── shared/                      @phuc/shared: types, API client and chat logic used by web/ and cli/
│
├── workspace/                   where the agent works on code by default, not in git
├── scripts/                     tests that run against the live servers
├── docs/                        these guides
├── .env                         your settings and secrets, not in git
└── .env.example                 the same settings without secrets
```

## Where do I change…?

| I want to… | Go to |
| --- | --- |
| Change how the assistant behaves | `instructions` in `src/mastra/agents/assistant.ts` |
| Add an agent | [4. Adding an agent](04-adding-an-agent.md) |
| Add a tool | [5. Adding a tool](05-adding-a-tool.md) |
| Make it remember more | `src/mastra/memory/conversation-memory.ts`, see [6. Memory and storage](06-memory-and-storage.md) |
| Use another model | `.env`, see [7. Model provider](07-model-provider.md) |
| Change the password | `.env`, see [3. Configuration](03-configuration.md) |
| Change colours or layout | `web/src/app/globals.css` and `web/src/components/`, see [8. Web app](08-web-app.md) |

## Rules the code follows

- **One concept per file.** Each harness file starts with a comment that says what it does and what it connects to.
- **Registries.** An agent or tool exists once it is listed in its folder's `index.ts`.
- **Settings in one place.** Harness files import `env` from `config/env.ts` and never read `process.env` themselves.
- **The two parts meet only over HTTP.** The web app never imports harness code. The link is `web/src/server/harness-client.ts`.

Next: [2. Request flow](02-request-flow.md)
