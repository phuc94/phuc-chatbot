import { toolLabel } from '@phuc/shared/tools'
import type { ChatMessage } from '@phuc/shared/types'
import { ApprovalCard } from './approval-card'
import { Markdown } from './markdown'

type Props = {
  message: ChatMessage
  live: boolean
  onRetry?: () => void
  onDecide?: (toolCallId: string, approved: boolean) => void
}

export function Message({ message, live, onRetry, onDecide }: Props) {
  if (message.role === 'user') {
    return (
      <div className="ml-auto max-w-[85%] rounded-2xl bg-raised px-4 py-2.5 leading-relaxed wrap-anywhere whitespace-pre-wrap">
        {message.text}
      </div>
    )
  }

  const waiting = live && !message.text
  const asked = new Set(message.approvals?.map((approval) => approval.tool))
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
      {/* A tool waiting for approval has its own card, so it gets no line until then. */}
      {[...new Set(message.tools.filter((tool) => !asked.has(tool)).map(toolLabel))].map((label) => (
        <p key={label} className="text-sm text-muted">
          {label}
        </p>
      ))}
      {message.approvals?.map((approval) => (
        <ApprovalCard
          key={approval.id}
          approval={approval}
          live={live}
          onDecide={onDecide && ((approved) => onDecide(approval.id, approved))}
        />
      ))}
      {waiting && !message.reasoning && !message.approvals?.some((a) => a.state === 'pending') && <p className="waiting text-sm text-muted">Waiting for the model…</p>}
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
