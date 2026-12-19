/**
 * The state of one open chat, and how each streamed event changes it. Pure functions with no React or DOM code,
 * so the web app's useChats and the CLI build on the same rules.
 */
import type { ChatEvent, ChatMessage } from './types'

export type Chat = {
  messages: ChatMessage[]
  status: 'loading' | 'ready' | 'answering'
  /** True once the server can stop the reply. */
  canStop: boolean
  loadError: string
}

export const EMPTY_CHAT: Chat = { messages: [], status: 'ready', canStop: false, loadError: '' }

export const newMessage = (role: ChatMessage['role'], text = ''): ChatMessage => ({
  id: crypto.randomUUID(),
  role,
  text,
  reasoning: '',
  tools: [],
})

/** Adds a question and an empty reply for the events to fill. A retry replaces the failed question and its error. */
export function startTurn(chat: Chat, text: string, retry = false): Chat {
  return {
    ...EMPTY_CHAT,
    status: 'answering',
    messages: [...(retry ? chat.messages.slice(0, -2) : chat.messages), newMessage('user', text), newMessage('assistant')],
  }
}

/** Applies one event to the last message, the reply being written. */
export function applyEvent(chat: Chat, event: ChatEvent): Chat {
  if (event.type === 'start') return { ...chat, canStop: true }
  const reply = { ...chat.messages[chat.messages.length - 1] }
  if (event.type === 'done') reply.stopped = event.stopped
  else if (event.type === 'text') reply.text += event.text
  else if (event.type === 'reasoning') reply.reasoning += event.text
  else if (event.type === 'tool') reply.tools = [...reply.tools, event.name]
  else if (event.type === 'approval') {
    reply.approvals = [...(reply.approvals ?? []), { id: event.id, tool: event.tool, args: event.args, state: 'pending' }]
  } else if (event.type === 'approval-decided') {
    reply.approvals = reply.approvals?.map((a) =>
      a.id === event.id
        ? { ...a, state: event.approved ? ('approved' as const) : ('declined' as const), ...(event.auto && { auto: true }) }
        : a,
    )
  } else reply.error = event.message
  const messages = [...chat.messages.slice(0, -1), reply]
  return event.type === 'done' ? { ...chat, messages, status: 'ready', canStop: false } : { ...chat, messages }
}

/** The approval the reply is waiting on, if any. */
export const pendingApproval = (chat: Chat) => chat.messages.at(-1)?.approvals?.find((a) => a.state === 'pending')
