'use client'

/**
 * Asks the user before the agent changes a file or runs a command, and shows exactly what would happen.
 */

import { useState } from 'react'
import { describeApproval } from '@phuc/shared/tools'
import type { Approval } from '@phuc/shared/types'

type Props = { approval: Approval; live: boolean; onDecide?: (approved: boolean) => void }

export function ApprovalCard({ approval, live, onDecide }: Props) {
  const [sending, setSending] = useState(false)
  const { title, blocks, details } = describeApproval(approval)
  const pending = approval.state === 'pending'

  function decide(approved: boolean) {
    setSending(true)
    onDecide?.(approved)
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line bg-panel px-4 py-3 text-sm">
      <p className="font-medium wrap-anywhere">{title}</p>
      {blocks.map((block, index) => (
        <div key={index} className="flex flex-col gap-1">
          {block.label && <span className="text-xs text-muted">{block.label}</span>}
          <pre className="max-h-80 overflow-auto rounded-md bg-raised px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap wrap-anywhere">
            {block.body || '(empty)'}
          </pre>
        </div>
      ))}
      {details.map((detail) => (
        <p key={detail.label} className="text-xs wrap-anywhere">
          <span className="text-muted">{detail.label}: </span>
          {detail.value}
        </p>
      ))}
      {pending && live && onDecide ? (
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            disabled={sending}
            onClick={() => decide(true)}
            className="rounded-md bg-accent px-3 py-1.5 font-medium text-on-accent disabled:opacity-60"
          >
            Allow
          </button>
          <button
            type="button"
            disabled={sending}
            onClick={() => decide(false)}
            className="rounded-md border border-line px-3 py-1.5 font-medium disabled:opacity-60"
          >
            Decline
          </button>
        </div>
      ) : (
        <p className="text-xs text-muted">
          {approval.state === 'approved' ? 'Allowed' : approval.state === 'declined' ? 'Declined' : 'Not answered'}
          {approval.auto && approval.state !== 'pending' ? ' by the permission mode' : ''}
        </p>
      )}
    </div>
  )
}
