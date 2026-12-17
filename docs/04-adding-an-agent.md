# 4. Adding an agent

An agent is a prompt plus a model, tools and memory. Adding one takes two files: the agent and one line in the registry.

The example is a translator.

## 1. Create the agent

`src/mastra/agents/translator.ts`:

```ts
/**
 * Translates between Vietnamese and English.
 */
import { Agent } from '@mastra/core/agent'
import { conversationMemory } from '../memory/conversation-memory.ts'
import { localModel } from '../model/local-model.ts'

export const translator = new Agent({
  id: 'translator',
  name: 'Translator',
  description: 'Translates text between Vietnamese and English.',
  instructions: `You are a translator.

- Translate Vietnamese into English, and any other language into Vietnamese.
- Reply with the translation only.
- Keep the tone, names and formatting of the original.`,
  model: localModel,
  memory: conversationMemory,
})
```

| Field | What it is for |
| --- | --- |
| `id` | The agent's name in the API: `/api/agents/translator`. Lowercase with dashes |
| `name`, `description` | Shown in Studio |
| `instructions` | The prompt. This decides most of the behaviour |
| `model` | `localModel` for Strata, see [7. Model provider](07-model-provider.md) |
| `tools` | Optional. A tool set such as `generalTools`, see [5. Adding a tool](05-adding-a-tool.md) |
| `memory` | Optional. Without it, the agent forgets each message once it has answered |

## 2. Register it

`src/mastra/agents/index.ts`:

```ts
import { assistant } from './assistant.ts'
import { translator } from './translator.ts'

export const agents = { assistant, translator }
```

## 3. Try it

Run `npm run dev`, open http://127.0.0.1:4111 and pick the new agent in Mastra Studio. Or call it from PowerShell:

```powershell
$body = @{ messages = @(@{ role = 'user'; content = 'Good morning, how are you?' }) } | ConvertTo-Json -Depth 5
(Invoke-RestMethod http://127.0.0.1:4111/api/agents/translator/generate -Method Post -ContentType 'application/json' -Body $body).text
```

Windows PowerShell can show Vietnamese letters garbled. Studio and the web app show them correctly.

## Using it in the web app

The web app talks to one agent, named by `AGENT_ID` in `web/src/server/harness-client.ts`. Registering an agent does not add it to the interface.

- **To replace the assistant** in the web app, change `AGENT_ID`.
- **To let people choose** an agent, the web app needs a new feature: a picker in the interface, the chosen id in the `POST /api/chat` body checked against a fixed list, and that id passed to `startRun` and `stopRun`. Save the choice with the chat, so that it continues with the same agent.

## Writing good instructions

- Start with who the agent is, in one line. Follow with short rules.
- Say what to do, not only what to avoid.
- Say when to use each tool if the model gets it wrong.
- Change one thing at a time and try the same questions again. A small local model can react strongly to small changes.

Next: [5. Adding a tool](05-adding-a-tool.md)
