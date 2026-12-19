import Link from 'next/link'
import type { ThreadSummary } from '@phuc/shared/types'
import { Icon } from './icons'

type Props = {
  threads: ThreadSummary[] | null
  error: string
  activeId: string
  open: boolean
  onClose: () => void
  onNew: () => void
  onOpen: (id: string) => void
  onDelete: (thread: ThreadSummary) => void
  onLogout: () => void
}

export function Sidebar({ threads, error, activeId, open, onClose, onNew, onOpen, onDelete, onLogout }: Props) {
  return (
    <>
      {open && <div className="fixed inset-0 z-10 bg-black/40 md:hidden" onClick={onClose} aria-hidden="true" />}
      <nav
        aria-label="Chats"
        className={`fixed inset-y-0 left-0 z-20 flex w-72 max-w-[85vw] flex-col border-r border-line bg-panel transition-transform md:visible md:static md:w-64 md:translate-x-0 ${
          open ? 'translate-x-0' : 'invisible -translate-x-full'
        }`}
      >
        <div className="flex items-center gap-2 p-3">
          <button
            type="button"
            onClick={onNew}
            className="flex h-10 flex-1 items-center gap-2 rounded-lg border border-line bg-page px-3 text-sm font-medium hover:bg-raised"
          >
            <Icon name="plus" />
            New chat
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat list"
            className="grid size-10 place-items-center rounded-lg hover:bg-raised md:hidden"
          >
            <Icon name="close" />
          </button>
        </div>

        <ul className="flex-1 overflow-y-auto px-3 pb-3">
          {error && <li className="px-2 py-2 text-sm text-danger">{error}</li>}
          {threads?.length === 0 && <li className="px-2 py-2 text-sm text-muted">Your chats will appear here.</li>}
          {threads?.map((thread) => (
            <li
              key={thread.id}
              className={`group flex items-center rounded-lg ${thread.id === activeId ? 'bg-raised' : 'hover:bg-raised/60'}`}
            >
              <button
                type="button"
                onClick={() => onOpen(thread.id)}
                aria-current={thread.id === activeId ? 'page' : undefined}
                title={thread.title}
                className="min-w-0 flex-1 truncate rounded-lg px-2 py-2.5 text-left text-sm"
              >
                {thread.title}
              </button>
              <button
                type="button"
                onClick={() => onDelete(thread)}
                aria-label={`Delete chat: ${thread.title}`}
                className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:text-danger md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
              >
                <Icon name="trash" />
              </button>
            </li>
          ))}
        </ul>

        <div className="border-t border-line p-3">
          <Link href="/basalt" className="flex h-10 w-full items-center rounded-lg px-2 text-sm hover:bg-raised">
            Basalt console
          </Link>
          <button type="button" onClick={onLogout} className="h-10 w-full rounded-lg px-2 text-left text-sm hover:bg-raised">
            Sign out
          </button>
        </div>
      </nav>
    </>
  )
}
