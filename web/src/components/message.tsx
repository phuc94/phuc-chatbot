import type { ChatMessage } from '@/shared/types'
import { Markdown } from './markdown'

const TOOL_LABELS: Record<string, string> = { currentTimeTool: 'Checked the current time' }

type Props = { message: ChatMessage; live: boolean; onRetry?: () => void }

export function Message({ message, live, onRetry }: Props) {
  if (message.role === 'user') {
    return (
      <div className="ml-auto max-w-[85%] rounded-2xl bg-raised px-4 py-2.5 leading-relaxed wrap-anywhere whitespace-pre-wrap">
        {message.text}
      </div>
    )
  }

  const waiting = live && !message.text
  return (
    <div className="flex flex-col gap-3">
      {message.reasoning && (
        <details className="text-sm text-muted">
          <summary className={`w-fit cursor-pointer select-none hover:text-ink ${waiting ? 'waiting' : ''}`}>
            Thinking
          </summary>
          <div className="mt-2 border-l-2 border-line pl-4 leading-relaxed wrap-anywhere whitespace-pre-wrap">
            {message.reasoning.trim()}
          </div>
        </details>
      )}
      {[...new Set(message.tools)].map((tool) => (
        <p key={tool} className="text-sm text-muted">
          {TOOL_LABELS[tool] ?? `Used ${tool}`}
        </p>
      ))}
      {waiting && !message.reasoning && <p className="waiting text-sm text-muted">Waiting for the model…</p>}
      {message.text && <Markdown text={message.text} />}
      {message.stopped && <p className="text-sm text-muted">You stopped this reply.</p>}
      {message.error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-danger-soft px-4 py-3 text-sm">
          <span className="text-danger">{message.error}</span>
          {onRetry && (
            <button type="button" onClick={onRetry} className="font-medium underline underline-offset-2">
              Try again
            </button>
          )}
        </div>
      )}
    </div>
  )
}
