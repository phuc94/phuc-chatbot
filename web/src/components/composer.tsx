'use client'

import { useState, type KeyboardEvent } from 'react'
import { PERMISSION_MODE_DESCRIPTIONS, PERMISSION_MODE_LABELS, PERMISSION_MODES, type PermissionMode } from '@phuc/shared/permissions'
import { MAX_MESSAGE_LENGTH, THINKING_EFFORT_LABELS, THINKING_EFFORTS, type ThinkingEffort } from '@phuc/shared/types'
import { Icon } from './icons'

type Props = {
  answering: boolean
  canStop: boolean
  effort: ThinkingEffort
  onEffortChange: (effort: ThinkingEffort) => void
  mode: PermissionMode
  onModeChange: (mode: PermissionMode) => void
  onSend: (text: string) => void
  onStop: () => void
}

export function Composer({ answering, canStop, effort, onEffortChange, mode, onModeChange, onSend, onStop }: Props) {
  const [text, setText] = useState('')

  function send() {
    const message = text.trim()
    if (!message || answering) return
    onSend(message)
    setText('')
  }

  function onKeyDown(event: KeyboardEvent) {
    // On a touch keyboard Enter adds a line. isComposing keeps Vietnamese and other input methods working.
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    if (window.matchMedia('(pointer: coarse)').matches) return
    event.preventDefault()
    send()
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        send()
      }}
      className="flex flex-col gap-1 rounded-2xl border border-line bg-panel p-2 focus-within:border-accent"
    >
      <textarea
        aria-label="Message"
        placeholder="Message the assistant"
        rows={1}
        maxLength={MAX_MESSAGE_LENGTH}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        className="field-sizing-content max-h-48 min-h-10 w-full resize-none bg-transparent px-2 py-2 text-base outline-none! placeholder:text-muted"
      />
      {/* Settings for the next reply on the left, Send on the right, so the message box keeps the full width. */}
      <div className="flex items-center gap-1">
        <select
          aria-label="Permission mode"
          title={`${PERMISSION_MODE_DESCRIPTIONS[mode]}. Applies to file changes and commands.`}
          value={mode}
          onChange={(event) => onModeChange(event.target.value as PermissionMode)}
          className={`h-8 min-w-0 cursor-pointer rounded-lg bg-transparent px-2 text-sm outline-none hover:bg-raised hover:text-ink focus-visible:bg-raised ${mode === 'auto' ? 'text-danger' : 'text-muted'}`}
        >
          {PERMISSION_MODES.map((value) => (
            <option key={value} value={value}>
              {PERMISSION_MODE_LABELS[value]}
            </option>
          ))}
        </select>
        <select
          aria-label="Thinking effort"
          title="How long the model thinks before it answers. Changing it mid-chat makes the next reply start slower."
          value={effort}
          onChange={(event) => onEffortChange(event.target.value as ThinkingEffort)}
          className="h-8 min-w-0 cursor-pointer rounded-lg bg-transparent px-2 text-sm text-muted outline-none hover:bg-raised hover:text-ink focus-visible:bg-raised"
        >
          {THINKING_EFFORTS.map((value) => (
            <option key={value} value={value}>
              {THINKING_EFFORT_LABELS[value]}
            </option>
          ))}
        </select>
        <span className="flex-1" />
        {answering ? (
          <button
            type="button"
            onClick={onStop}
            disabled={!canStop}
            aria-label="Stop answering"
            className="grid size-9 shrink-0 place-items-center rounded-xl bg-ink text-page disabled:opacity-50"
          >
            <span className="size-3.5 rounded-[3px] bg-current" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!text.trim()}
            aria-label="Send message"
            className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-on-accent disabled:opacity-40"
          >
            <Icon name="send" />
          </button>
        )}
      </div>
    </form>
  )
}
