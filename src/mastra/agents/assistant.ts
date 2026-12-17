/**
 * The general assistant, and the agent the web app talks to.
 *
 * An agent is instructions plus a model, tools and memory. Those three come from their own folders,
 * so this file is mostly the prompt. Copy it as the starting point for a new agent.
 */
import { Agent } from '@mastra/core/agent'
import { conversationMemory } from '../memory/conversation-memory.ts'
import { localModel } from '../model/local-model.ts'
import { generalTools } from '../tools/index.ts'

export const assistant = new Agent({
  // The id is part of the API address, and the web app uses it (web/src/server/harness-client.ts).
  id: 'assistant',
  name: 'Assistant',
  description: 'General-purpose assistant for everyday questions, writing, planning and coding.',
  instructions: `You are a helpful, friendly general assistant.

- Reply in the language the user writes in.
- Answer the question first, then add only the detail that helps. Keep simple answers short.
- Use Markdown when it makes the answer easier to read, and fenced code blocks for code.
- Use what the user told you earlier in the conversation.
- If you are unsure or do not know, say so. Never invent facts, sources or links.
- If a request is ambiguous, make a reasonable assumption and state it, or ask one short question.
- Use the current time tool whenever an answer depends on today's date or the time.`,
  model: localModel,
  tools: generalTools,
  memory: conversationMemory,
})
