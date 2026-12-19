# 5. Adding a tool

A tool is a function the model can ask for: look something up, calculate something, call a service. Adding one takes two files: the tool and one line in the registry.

The example counts words, which language models do badly on their own.

## 1. Create the tool

`src/mastra/tools/word-count.ts`:

```ts
/**
 * Counts the words and characters in a text, because models guess these numbers.
 */
import { createTool } from '@mastra/core/tools'
import { z } from 'zod'

export const wordCountTool = createTool({
  id: 'count-words',
  description: 'Count the words and characters in a text. Use it whenever an exact count is asked for.',
  inputSchema: z.object({
    text: z.string().describe('The text to count'),
  }),
  outputSchema: z.object({
    words: z.number(),
    characters: z.number(),
  }),
  execute: async ({ text }) => ({
    words: text.split(/\s+/).filter(Boolean).length,
    characters: text.length,
  }),
})
```

| Field | What it is for |
| --- | --- |
| `id` | A unique name |
| `description` | **The model reads this** to decide when to use the tool. Say what it does and when to use it |
| `inputSchema` | What the model must provide. Mastra checks it before running the tool. Describe each field |
| `outputSchema` | What the tool returns |
| `execute` | The code. It gets the checked input |

## 2. Register it

`src/mastra/tools/index.ts`:

```ts
import { currentTimeTool } from './current-time.ts'
import { wordCountTool } from './word-count.ts'

export const generalTools = { currentTimeTool, wordCountTool }

export const tools = { ...generalTools }
```

The assistant uses `generalTools`, so it has the new tool right away.

## 3. Try it

Run `npm run dev` and ask: "Use your tool to count the words in: the quick brown fox". The web app shows a line above the answer when a tool was used.

That line says "Used wordCountTool" by default. To show something friendlier, add the registry name to `TOOL_LABELS` in `shared/src/tools.ts` (the web app and the CLI both use it):

```ts
const TOOL_LABELS: Record<string, string> = {
  currentTimeTool: 'Checked the current time',
  wordCountTool: 'Counted the words',
}
```

## Tools for one agent only

Make a new set instead of growing `generalTools`. A model with fewer tools picks the right one more often.

```ts
/** For the writing agent. */
export const writingTools = { wordCountTool }

export const tools = { ...generalTools, ...writingTools }
```

Then use `tools: writingTools` in that agent, or `{ ...generalTools, ...writingTools }` for both sets.

## Good habits

- **Return small results.** Everything a tool returns is added to the prompt and slows the reply.
- **Use a time limit** for network calls: `fetch(url, { signal: AbortSignal.timeout(10_000) })`.
- **Put keys in `.env`** and read them through `src/mastra/config/env.ts`.
- **Be careful with tools that change things.** The model decides when to call a tool, and text it has read can influence that decision. A tool that sends, deletes or pays should ask the user first. Add `requireApproval: true` to `createTool` (see [tool approval](https://mastra.ai/docs/agents/agent-approval)): the web app then shows a card with the tool's input and waits for **Allow** or **Decline**. To give the card a clear title and preview, add the tool to `describeApproval()` in `shared/src/tools.ts`.

Next: [6. Memory and storage](06-memory-and-storage.md)
