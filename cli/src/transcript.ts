/**
 * The chat as lines of terminal text. The CLI draws the whole screen itself (Ink's alternate screen): this file
 * turns messages into wrapped, coloured lines, and the app shows the newest ones that fit above the input.
 */
import wrapAnsi from 'wrap-ansi'
import { describeApproval, toolLabel } from '@phuc/shared/tools'
import type { ChatMessage } from '@phuc/shared/types'
import { renderMarkdown } from './markdown.ts'

/** The reply in the order it happened: text, then a tool, then more text. Saved chats only know the tools' names. */
export type Part = { type: 'text'; text: string } | { type: 'tool'; name: string }

export type Item =
  | { key: string; kind: 'banner'; text: string }
  | { key: string; kind: 'notice'; text: string; tone?: 'error' | 'muted' | 'heading' }
  | { key: string; kind: 'message'; message: ChatMessage; parts?: Part[] }

const style = (open: string, close: string) => (text: string) => `\x1b[${open}m${text}\x1b[${close}m`
const gray = style('90', '39')
const dim = style('2', '22')
const dimItalic = style('2;3', '22;23')
const red = style('31', '39')
const green = style('32', '39')
const yellow = style('33', '39')
const cyan = style('36', '39')
const bold = style('1', '22')

const THINKING_TAIL_LINES = 4
const SPINNER = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏']

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length

/** Wraps to the width and splits into rows, so each array entry is exactly one terminal row. */
export function wrap(text: string, width: number): string[] {
  return wrapAnsi(text, width, { hard: true, trim: false }).split('\n')
}

function decided(message: ChatMessage): string[] {
  return (message.approvals ?? [])
    .filter((approval) => approval.state !== 'pending')
    .map((approval) => {
      const text = `${describeApproval(approval).title}${approval.auto ? ' (by the mode)' : ''}`
      return approval.state === 'approved' ? green(`  ✓ Allowed: ${text}`) : yellow(`  ✗ Declined: ${text}`)
    })
}

function replyBlocks(message: ChatMessage, parts: Part[] | undefined, showThinking: boolean, width: number): string[] {
  const body = parts ?? [...message.tools.map((name) => ({ type: 'tool' as const, name })), { type: 'text' as const, text: message.text }]
  const blocks: string[] = []
  const thinking = message.reasoning.trim()
  if (thinking) {
    blocks.push(
      showThinking
        ? dimItalic(thinking.replace(/^/gm, '  │ '))
        : gray(`  ✻ Thought for ${words(thinking).toLocaleString('en')} words (/thinking to show)`),
    )
  }
  for (const part of body) {
    if (part.type === 'tool') blocks.push(gray(`  ⏺ ${toolLabel(part.name)}`))
    else if (part.text.trim()) blocks.push(renderMarkdown(part.text, width))
  }
  blocks.push(...decided(message))
  if (message.error) blocks.push(red(message.error))
  if (message.stopped) blocks.push(dim('Stopped.'))
  return blocks
}

/** One printed item as rows, with a blank row above it. */
export function itemLines(item: Item, width: number, showThinking: boolean): string[] {
  if (item.kind === 'banner') return wrap(item.text, width)
  let text: string
  if (item.kind === 'notice') {
    const paint = item.tone === 'error' ? red : item.tone === 'heading' ? cyan : item.tone === 'muted' ? dim : (t: string) => t
    text = paint(item.text)
  } else if (item.message.role === 'user') {
    text = `${bold(cyan('› '))}${item.message.text.replace(/\n/g, '\n  ')}`
  } else {
    text = replyBlocks(item.message, item.parts, showThinking, width).join('\n')
  }
  return ['', ...wrap(text, width)]
}

/** The reply being written: the thinking so far (its last lines), then text and tool lines, then a spinner. */
export function liveLines(message: ChatMessage, parts: Part[], showThinking: boolean, width: number, tick: number): string[] {
  const blocks: string[] = []
  const hasText = parts.some((part) => part.type === 'text' && part.text.trim())
  const thinking = message.reasoning.trim()
  if (thinking && (showThinking || !hasText)) {
    const shown = showThinking ? thinking : thinking.split('\n').slice(-THINKING_TAIL_LINES).join('\n')
    blocks.push(dimItalic(shown.replace(/^/gm, '  │ ')))
  } else if (thinking) {
    blocks.push(gray(`  ✻ Thought for ${words(thinking).toLocaleString('en')} words`))
  }
  for (const part of parts) {
    if (part.type === 'tool') blocks.push(gray(`  ⏺ ${toolLabel(part.name)}`))
    else if (part.text.trim()) blocks.push(renderMarkdown(part.text, width))
  }
  blocks.push(...decided(message))
  if (message.error) blocks.push(red(message.error))
  const waiting = !message.error && !message.approvals?.some((a) => a.state === 'pending')
  if (waiting) {
    const doing = hasText ? 'Writing' : thinking ? 'Thinking' : 'Working'
    blocks.push(`\x1b[35m${SPINNER[tick % SPINNER.length]} ${doing}…\x1b[39m ${dim('(Esc to stop)')}`)
  }
  return ['', ...wrap(blocks.join('\n'), width)]
}
