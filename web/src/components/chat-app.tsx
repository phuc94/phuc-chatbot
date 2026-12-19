'use client'

import { useEffect, useRef, useState } from 'react'
import type { ThreadSummary } from '@phuc/shared/types'
import { Composer } from './composer'
import { Icon } from './icons'
import { Message } from './message'
import { Sidebar } from './sidebar'
import { useChats } from './use-chats'
import { usePermissionMode, useThinkingEffort } from './use-thinking-effort'

export function ChatApp({ initialThreadId }: { initialThreadId: string | null }) {
  const { threads, threadsError, activeId, chat, open, startNew, send, stop, remove, decide, changeMode } = useChats(initialThreadId)
  const [menuOpen, setMenuOpen] = useState(false)
  const [effort, setEffort] = useThinkingEffort()
  const [mode, setMode] = usePermissionMode()
  const scroller = useRef<HTMLDivElement>(null)
  const stickToEnd = useRef(true)

  const answering = chat.status === 'answering'
  const { messages } = chat
  const title = threads?.find((thread) => thread.id === activeId)?.title ?? 'New chat'

  useEffect(() => {
    stickToEnd.current = true
  }, [activeId])

  // Follow the reply as it grows, unless the reader has scrolled up.
  useEffect(() => {
    const element = scroller.current
    if (element && stickToEnd.current) element.scrollTop = element.scrollHeight
  }, [messages])

  async function deleteThread(thread: ThreadSummary) {
    if (!window.confirm(`Delete "${thread.title}"? This cannot be undone.`)) return
    try {
      await remove(thread.id)
      if (thread.id === activeId) startNew()
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'The chat could not be deleted.')
    }
  }

  async function logout() {
    await fetch('/api/logout', { method: 'POST' }).catch(() => null)
    window.location.assign('/login')
  }

  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar
        threads={threads}
        error={threadsError}
        activeId={activeId}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onNew={() => {
          startNew()
          setMenuOpen(false)
        }}
        onOpen={(id) => {
          open(id)
          setMenuOpen(false)
        }}
        onDelete={deleteThread}
        onLogout={logout}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-3 md:px-6">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open chat list"
            className="grid size-10 place-items-center rounded-lg hover:bg-raised md:hidden"
          >
            <Icon name="menu" />
          </button>
          <h1 className="truncate text-sm font-medium">{title}</h1>
        </header>

        <div
          ref={scroller}
          onScroll={(event) => {
            const { scrollHeight, scrollTop, clientHeight } = event.currentTarget
            stickToEnd.current = scrollHeight - scrollTop - clientHeight < 80
          }}
          className="flex-1 overflow-y-auto"
        >
          <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col gap-7 px-4 py-6 md:px-6">
            {chat.status === 'loading' && <p className="text-sm text-muted">Loading chat…</p>}
            {chat.status === 'ready' && messages.length === 0 && !chat.loadError && (
              <p className="my-auto text-center text-xl text-muted">What can I help with?</p>
            )}
            {messages.map((message, index) => {
              const last = index === messages.length - 1
              const question = messages[index - 1]
              const canRetry = last && message.error && !answering && question?.role === 'user'
              return (
                <Message
                  key={message.id}
                  message={message}
                  live={answering && last}
                  onRetry={canRetry ? () => void send(activeId, question.text, effort, mode, true) : undefined}
                  onDecide={(toolCallId, approved) => void decide(activeId, toolCallId, approved)}
                />
              )
            })}
            {chat.loadError && (
              <div role="alert" className="flex flex-wrap gap-3 rounded-lg bg-danger-soft px-4 py-3 text-sm">
                <span className="text-danger">{chat.loadError}</span>
                <button type="button" onClick={() => open(activeId)} className="font-medium underline underline-offset-2">
                  Reload chat
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="mx-auto w-full max-w-3xl shrink-0 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-6 md:pb-5">
          <Composer
            key={activeId}
            answering={answering || chat.status === 'loading'}
            canStop={chat.canStop}
            effort={effort}
            onEffortChange={setEffort}
            mode={mode}
            onModeChange={(next) => {
              setMode(next)
              void changeMode(activeId, next)
            }}
            onSend={(text) => {
              stickToEnd.current = true
              void send(activeId, text, effort, mode)
            }}
            onStop={() => void stop(activeId)}
          />
        </div>
      </main>
    </div>
  )
}
