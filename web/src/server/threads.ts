/**
 * Saved conversations: list, read and delete, all kept in Mastra's memory.
 * Also turns Mastra's stored message format into the simple one the interface uses.
 */
import 'server-only'
import type { ChatMessage, ThreadSummary } from '@phuc/shared/types'
import { AGENT_ID, harness, RESOURCE_ID } from './harness-client'

const thread = (threadId: string) => harness.getMemoryThread({ threadId, agentId: AGENT_ID })

function isNotFound(error: unknown): boolean {
  return error instanceof Error && 'status' in error && error.status === 404
}

export async function listThreads(): Promise<ThreadSummary[]> {
  const { threads } = await harness.listMemoryThreads({
    resourceId: RESOURCE_ID,
    agentId: AGENT_ID,
    perPage: 200,
    orderBy: { field: 'updatedAt', direction: 'DESC' },
  })
  return threads.map(({ id, title, updatedAt }) => ({
    id,
    title: title || 'Untitled chat',
    updatedAt: new Date(updatedAt).toISOString(),
  }))
}

/** 'foreign' means the id exists but belongs to something else, such as a Studio chat. */
export async function threadState(threadId: string): Promise<'own' | 'foreign' | 'missing'> {
  try {
    const { resourceId } = await thread(threadId).get()
    return resourceId === RESOURCE_ID ? 'own' : 'foreign'
  } catch (error) {
    if (isNotFound(error)) return 'missing'
    throw error
  }
}

export async function deleteThread(threadId: string): Promise<void> {
  await thread(threadId).delete()
}

/** The client SDK leaves stored messages untyped. These are the fields used here. */
type StoredMessage = { id: string; role: string; content: { parts: StoredPart[] } }
type StoredPart = {
  type: string
  text?: string
  reasoning?: string
  toolInvocation?: { toolName?: string }
}

export async function listMessages(threadId: string): Promise<ChatMessage[]> {
  const { messages } = await thread(threadId).listMessages({
    perPage: 1000,
    orderBy: { field: 'createdAt', direction: 'ASC' },
  })
  return (messages as StoredMessage[]).flatMap((message) => {
    if (message.role !== 'user' && message.role !== 'assistant') return []
    const result: ChatMessage = { id: message.id, role: message.role, text: '', reasoning: '', tools: [] }
    let toolSinceText = false
    for (const part of message.content.parts) {
      if (part.type === 'text' && part.text) {
        // Text from before and after a tool call, kept apart as in the live reply.
        result.text += (toolSinceText && result.text ? '\n\n' : '') + part.text
        toolSinceText = false
      }
      if (part.type === 'tool-invocation') toolSinceText = true
      if (part.type === 'reasoning') result.reasoning += part.reasoning ?? ''
      if (part.type === 'tool-invocation') result.tools.push(part.toolInvocation?.toolName ?? 'tool')
      if (part.type === 'error') result.error = 'This reply failed.'
    }
    return [result]
  })
}
