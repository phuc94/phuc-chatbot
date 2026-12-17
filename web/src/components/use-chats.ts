'use client'

/**
 * All chat state for the interface: the chat list, each opened chat, and sending, stopping and reconnecting.
 * Several chats can be answering at once, so state is kept per chat id.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChatEvent, ChatMessage, ThreadDetail, ThreadSummary } from '@/shared/types'
import { api, messageOf, post, readEvents } from './chat-api'

type Chat = {
  messages: ChatMessage[]
  status: 'loading' | 'ready' | 'answering'
  /** True once the server can stop the reply. */
  canStop: boolean
  loadError: string
}

const EMPTY: Chat = { messages: [], status: 'ready', canStop: false, loadError: '' }

const newMessage = (role: ChatMessage['role'], text = ''): ChatMessage => ({
  id: crypto.randomUUID(),
  role,
  text,
  reasoning: '',
  tools: [],
})

function applyEvent(chat: Chat, event: ChatEvent): Chat {
  if (event.type === 'start') return { ...chat, canStop: true }
  const reply = { ...chat.messages[chat.messages.length - 1] }
  if (event.type === 'done') reply.stopped = event.stopped
  else if (event.type === 'text') reply.text += event.text
  else if (event.type === 'reasoning') reply.reasoning += event.text
  else if (event.type === 'tool') reply.tools = [...reply.tools, event.name]
  else reply.error = event.message
  const messages = [...chat.messages.slice(0, -1), reply]
  return event.type === 'done' ? { ...chat, messages, status: 'ready', canStop: false } : { ...chat, messages }
}

export function useChats(initialThreadId: string | null) {
  const [threads, setThreads] = useState<ThreadSummary[] | null>(null)
  const [threadsError, setThreadsError] = useState('')
  const [chats, setChats] = useState<Record<string, Chat>>({})
  const [activeId, setActiveId] = useState(() => initialThreadId ?? crypto.randomUUID())
  /** Chats with a request open, so that opening one again does not attach a second reader. */
  const busy = useRef(new Set<string>())
  /** The chat on screen, for callbacks that run after the user may have switched. */
  const onScreen = useRef(activeId)

  const update = useCallback((id: string, change: (chat: Chat) => Chat) => {
    setChats((all) => ({ ...all, [id]: change(all[id] ?? EMPTY) }))
  }, [])

  const refreshThreads = useCallback(async () => {
    try {
      const body = await (await api('/api/threads')).json()
      setThreads(body.threads)
      setThreadsError('')
    } catch (error) {
      setThreadsError(messageOf(error))
    }
  }, [])

  const load = useCallback(
    async (id: string) => {
      if (busy.current.has(id)) return
      busy.current.add(id)
      const fetchDetail = async (): Promise<ThreadDetail> => (await api(`/api/threads/${id}`)).json()
      try {
        const { messages, pending } = await fetchDetail()
        if (pending === null) {
          update(id, () => ({ ...EMPTY, messages }))
          return
        }
        update(id, () => ({
          ...EMPTY,
          status: 'answering',
          messages: [...messages, newMessage('user', pending), newMessage('assistant')],
        }))
        const response = await api(`/api/threads/${id}/stream`)
        if (response.status === 204) {
          // The reply finished between the two requests, so the saved chat is complete.
          const saved = await fetchDetail()
          update(id, () => ({ ...EMPTY, messages: saved.messages }))
        } else {
          await readEvents(response, (event) => update(id, (chat) => applyEvent(chat, event)))
        }
        void refreshThreads()
      } catch (error) {
        update(id, (chat) => ({ ...chat, status: 'ready', canStop: false, loadError: messageOf(error) }))
      } finally {
        busy.current.delete(id)
      }
    },
    [refreshThreads, update],
  )

  const send = useCallback(
    async (id: string, text: string, retry = false) => {
      if (busy.current.has(id)) return
      busy.current.add(id)
      update(id, (chat) => ({
        ...EMPTY,
        status: 'answering',
        // A retry replaces the failed question and its error.
        messages: [
          ...(retry ? chat.messages.slice(0, -2) : chat.messages),
          newMessage('user', text),
          newMessage('assistant'),
        ],
      }))

      let accepted = false
      try {
        const response = await post('/api/chat', { threadId: id, message: text })
        accepted = true
        await readEvents(response, (event) => {
          update(id, (chat) => applyEvent(chat, event))
          if (event.type !== 'start') return
          // A new chat exists from this point, so list it and make the address reloadable.
          void refreshThreads()
          if (onScreen.current === id) window.history.replaceState(null, '', `/?chat=${id}`)
        })
      } catch (error) {
        busy.current.delete(id)
        if (accepted) {
          // The reply goes on without this connection, so pick it up again.
          await load(id)
        } else {
          update(id, (chat) => ({
            ...applyEvent(chat, { type: 'error', message: messageOf(error) }),
            status: 'ready',
            canStop: false,
          }))
        }
      } finally {
        busy.current.delete(id)
        void refreshThreads()
      }
    },
    [load, refreshThreads, update],
  )

  const open = useCallback(
    (id: string) => {
      setActiveId(id)
      onScreen.current = id
      window.history.replaceState(null, '', `/?chat=${id}`)
      if (busy.current.has(id)) return
      update(id, (chat) => (chat.messages.length > 0 ? { ...chat, loadError: '' } : { ...EMPTY, status: 'loading' }))
      void load(id)
    },
    [load, update],
  )

  const startNew = useCallback(() => {
    const id = crypto.randomUUID()
    setActiveId(id)
    onScreen.current = id
    window.history.replaceState(null, '', '/')
  }, [])

  const remove = useCallback(async (id: string) => {
    await api(`/api/threads/${id}`, { method: 'DELETE' })
    setThreads((all) => all?.filter((thread) => thread.id !== id) ?? null)
  }, [])

  const stop = useCallback(
    async (id: string) => {
      update(id, (chat) => ({ ...chat, canStop: false }))
      try {
        await post('/api/chat/stop', { threadId: id })
      } catch {
        update(id, (chat) => ({ ...chat, canStop: chat.status === 'answering' }))
      }
    },
    [update],
  )

  useEffect(() => {
    void refreshThreads()
    if (initialThreadId) void load(initialThreadId)
  }, [initialThreadId, load, refreshThreads])

  const fallback: Chat = activeId === initialThreadId ? { ...EMPTY, status: 'loading' } : EMPTY
  return { threads, threadsError, activeId, chat: chats[activeId] ?? fallback, open, startNew, send, stop, remove }
}
