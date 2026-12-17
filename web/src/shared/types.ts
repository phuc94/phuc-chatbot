/**
 * Types used by both the server and the browser. ChatEvent is the streaming format between them.
 */

export type ThreadSummary = { id: string; title: string; updatedAt: string }

export type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  text: string
  reasoning: string
  tools: string[]
  error?: string
  /** Set when the user stopped this reply. Not saved. */
  stopped?: boolean
}

export type ThreadDetail = {
  messages: ChatMessage[]
  /** The question being answered right now, when a reply is still in progress. */
  pending: string | null
}

/** One line of the newline-delimited JSON stream sent to the browser. */
export type ChatEvent =
  | { type: 'start' }
  | { type: 'reasoning'; text: string }
  | { type: 'text'; text: string }
  | { type: 'tool'; name: string }
  | { type: 'error'; message: string }
  | { type: 'done'; stopped: boolean }

export const MAX_MESSAGE_LENGTH = 20_000
