'use client'

import { useState, type KeyboardEvent } from 'react'
import { MAX_MESSAGE_LENGTH } from '@/shared/types'
import { Icon } from './icons'

type Props = { answering: boolean; canStop: boolean; onSend: (text: string) => void; onStop: () => void }

export function Composer({ answering, canStop, onSend, onStop }: Props) {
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
      className="flex items-end gap-2 rounded-2xl border border-line bg-panel p-2 focus-within:border-accent"
    >
      <textarea
        aria-label="Message"
        placeholder="Message the assistant"
        rows={1}
        maxLength={MAX_MESSAGE_LENGTH}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        className="field-sizing-content max-h-48 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-base outline-none placeholder:text-muted"
      />
      {answering ? (
        <button
          type="button"
          onClick={onStop}
          disabled={!canStop}
          aria-label="Stop answering"
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink text-page disabled:opacity-50"
        >
          <span className="size-3.5 rounded-[3px] bg-current" />
        </button>
      ) : (
        <button
          type="submit"
          disabled={!text.trim()}
          aria-label="Send message"
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-on-accent disabled:opacity-40"
        >
          <Icon name="send" />
        </button>
      )}
    </form>
  )
}
