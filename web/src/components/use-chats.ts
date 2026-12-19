'use client'

/**
 * All chat state for the interface: the chat list, each opened chat, and sending, stopping and reconnecting.
 * Several chats can be answering at once, so state is kept per chat id.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { applyEvent, type Chat, EMPTY_CHAT as EMPTY, newMessage, startTurn } from '@phuc/shared/chat-state'
import type { PermissionMode } from '@phuc/shared/permissions'
import type { ThinkingEffort, ThreadDetail, ThreadSummary } from '@phuc/shared/types'
import { api, messageOf, post, readEvents } from './chat-api'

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
    async (id: string, text: string, effort: ThinkingEffort, mode: PermissionMode, retry = false) => {
      if (busy.current.has(id)) return
      busy.current.add(id)
      // A retry replaces the failed question and its error.
      update(id, (chat) => startTurn(chat, text, retry))

      let accepted = false
      try {
        const response = await post('/api/chat', { threadId: id, message: text, effort, mode })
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

  /** The reply continues in the stream that is already open, so this only sends the answer. */
  const decide = useCallback(
    async (id: string, toolCallId: string, approved: boolean) => {
      try {
        await post('/api/chat/approve', { threadId: id, toolCallId, approved })
      } catch (error) {
        window.alert(messageOf(error))
      }
    },
    [],
  )

  /** A new mode also applies to the reply being written, and answers a waiting approval if it can. */
  const changeMode = useCallback(async (id: string, mode: PermissionMode) => {
    if (!busy.current.has(id)) return
    await post('/api/chat/mode', { threadId: id, mode }).catch(() => {})
  }, [])

  useEffect(() => {
    void refreshThreads()
    if (initialThreadId) void load(initialThreadId)
  }, [initialThreadId, load, refreshThreads])

  const fallback: Chat = activeId === initialThreadId ? { ...EMPTY, status: 'loading' } : EMPTY
  return { threads, threadsError, activeId, chat: chats[activeId] ?? fallback, open, startNew, send, stop, remove, decide, changeMode }
}
