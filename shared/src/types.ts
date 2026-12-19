import type { PermissionMode } from './permissions'

/**
 * Types used by the server, the web app and the CLI. ChatEvent is the streaming format between them.
 */

export type ThreadSummary = { id: string; title: string; updatedAt: string }

/** A file change or command that waits for the user's yes before it runs. */
export type Approval = {
  id: string
  tool: string
  args: Record<string, unknown>
  state: 'pending' | 'approved' | 'declined'
  /** Answered by the permission mode, not by the user. */
  auto?: boolean
}

export type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  text: string
  reasoning: string
  tools: string[]
  /** Only while the reply is live. Saved chats show the tools that ran. */
  approvals?: Approval[]
  error?: string
  /** Set when the user stopped this reply. Not saved. */
  stopped?: boolean
}

export type ThreadDetail = {
  messages: ChatMessage[]
  /** The question being answered right now, when a reply is still in progress. */
  pending: string | null
}

/** One line of the newline-delimited JSON stream sent to the web app and the CLI. */
export type ChatEvent =
  | { type: 'start' }
  | { type: 'reasoning'; text: string }
  | { type: 'text'; text: string }
  | { type: 'tool'; name: string }
  | { type: 'approval'; id: string; tool: string; args: Record<string, unknown> }
  | { type: 'approval-decided'; id: string; approved: boolean; auto?: boolean }
  | { type: 'error'; message: string }
  | { type: 'done'; stopped: boolean }

/** The body of POST /api/chat. */
export type SendRequest = {
  threadId: string
  message: string
  effort?: ThinkingEffort
  /** How approvals are answered. Unset means `ask`. */
  mode?: PermissionMode
  /**
   * An absolute folder on the server's PC for the agent's workspace, for this reply only. The CLI sets it with
   * /workspace; the web app leaves it out, so WORKSPACE_DIR is used.
   */
  workspace?: string
}

export const MAX_MESSAGE_LENGTH = 20_000

/**
 * How hard the model thinks before it answers. The values are Basalt's `reasoning_effort` tiers that Qwen4 has
 * its own instruction for: `none` turns thinking off, and `high` is Qwen4's default.
 */
export const THINKING_EFFORTS = ['none', 'low', 'high', 'xhigh'] as const
export type ThinkingEffort = (typeof THINKING_EFFORTS)[number]
export const DEFAULT_THINKING_EFFORT: ThinkingEffort = 'high'
export const THINKING_EFFORT_LABELS: Record<ThinkingEffort, string> = {
  none: 'None',
  low: 'Low',
  high: 'High (default)',
  xhigh: 'Extra High',
}
export const isThinkingEffort = (value: unknown): value is ThinkingEffort =>
  (THINKING_EFFORTS as readonly unknown[]).includes(value)
