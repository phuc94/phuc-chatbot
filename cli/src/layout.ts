/**
 * Line counting for the screen layout. Ink redraws only the bottom of the screen (the reply being written, the
 * input and the status line), so that part must stay shorter than the terminal, and the app needs to know roughly
 * how tall printed messages are to keep the input bar at the bottom.
 */
import { stripVTControlCharacters } from 'node:util'
import wrapAnsi from 'wrap-ansi'
import { describeApproval, toolLabel } from '@phuc/shared/tools'
import type { ChatMessage } from '@phuc/shared/types'
import { renderMarkdown } from './markdown.ts'
import type { Part } from './view.tsx'

const GRAY = (text: string) => `\x1b[90m${text}\x1b[39m`
const DIM_ITALIC = (text: string) => `\x1b[2;3m${text}\x1b[22;23m`

/** Terminal rows that text takes at this width. */
export function rowsOf(text: string, width: number): number {
  return text.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(stripVTControlCharacters(line).length / width)), 0)
}

/** Wraps to the width and keeps the last `max` rows, with a note on top when some were cut. */
export function tail(text: string, width: number, max: number): string {
  const lines = wrapAnsi(text, width, { hard: true, trim: false }).split('\n')
  if (lines.length <= max) return text
  return [GRAY(`  … ${lines.length - max + 1} more lines above, shown in full when the reply ends`), ...lines.slice(-(max - 1))].join('\n')
}

const THINKING_TAIL_LINES = 4

/** The reply being written, as one block of text: thinking tail, then text and tool lines in order. */
export function liveText(message: ChatMessage, parts: Part[], showThinking: boolean): string {
  const blocks: string[] = []
  const hasText = parts.some((part) => part.type === 'text' && part.text.trim())
  const thinking = message.reasoning.trim()
  if (thinking && (showThinking || !hasText)) {
    const shown = showThinking ? thinking : thinking.split('\n').slice(-THINKING_TAIL_LINES).join('\n')
    blocks.push(DIM_ITALIC(shown.replace(/^/gm, '  ')))
  } else if (thinking) {
    blocks.push(GRAY('  ✻ Thinking done'))
  }
  for (const part of parts) {
    if (part.type === 'tool') blocks.push(GRAY(`  ⏺ ${toolLabel(part.name)}`))
    else if (part.text.trim()) blocks.push(renderMarkdown(part.text))
  }
  for (const approval of message.approvals ?? []) {
    if (approval.state === 'pending') continue
    const mark = approval.state === 'approved' ? '\x1b[32m  ✓ Allowed: ' : '\x1b[33m  ✗ Declined: '
    blocks.push(`${mark}${describeApproval(approval).title}${approval.auto ? ' (by the mode)' : ''}\x1b[39m`)
  }
  return blocks.join('\n')
}

/** Roughly how many rows a printed message takes, including the blank line above it. */
export function messageRows(message: ChatMessage, parts: Part[] | undefined, showThinking: boolean, width: number): number {
  if (message.role === 'user') return 1 + rowsOf(`› ${message.text}`, width)
  const body = parts ?? [...message.tools.map((name) => ({ type: 'tool' as const, name })), { type: 'text' as const, text: message.text }]
  let rows = 1
  if (message.reasoning.trim()) rows += showThinking ? rowsOf(message.reasoning.trim(), width - 2) : 1
  for (const part of body) rows += part.type === 'tool' ? 1 : part.text.trim() ? rowsOf(renderMarkdown(part.text), width) : 0
  rows += message.approvals?.filter((a) => a.state !== 'pending').length ?? 0
  if (message.error) rows += rowsOf(message.error, width)
  if (message.stopped) rows += 1
  return rows
}
