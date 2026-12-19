/**
 * The parts of the screen under the chat: the approval prompt, command suggestions and the Basalt line.
 * The chat itself is drawn as lines of text (transcript.ts).
 * Ink renders `<Box>` and `<Text>` instead of HTML, so none of the web app's components fit here.
 */
import { Box, Text } from 'ink'
import { type BasaltState, compact, gib, headline, int, num } from '@phuc/shared/basalt'
import { describeApproval, toolLabel } from '@phuc/shared/tools'
import { PERMISSION_MODE_LABELS, type PermissionMode } from '@phuc/shared/permissions'
import type { Approval, ChatMessage } from '@phuc/shared/types'
import type { Suggestion } from './commands.ts'

type ApprovalProps = {
  approval: Approval
  sending: boolean
  width: number
  maxRows: number
  /** The folder the CLI picked with /workspace, or none for the server's WORKSPACE_DIR. */
  workspace?: string
  /** What "a" switches to: Accept edits for file edits, Auto for the rest. */
  alwaysMode: PermissionMode
}

/** Asks before a file change or command. Long previews are cut to fit the screen; the web app shows them whole. */
export function ApprovalPrompt({ approval, sending, width, maxRows, workspace, alwaysMode }: ApprovalProps) {
  const { title, blocks, details } = describeApproval(approval)
  const inner = Math.max(20, width - 4)
  // Rows left for the previews after the title, the tool line, details, the keys and the border.
  const room = Math.max(6, (Number.isFinite(maxRows) ? maxRows : 24) - 8 - details.length)
  const perBlock = Math.max(2, Math.floor(room / Math.max(1, blocks.length)) - 1)
  return (
    <Box flexDirection="column" borderStyle="round" borderColor="yellow" paddingX={1} marginTop={1}>
      <Text bold color="yellow">
        {'Permission needed · '}
        {title}
      </Text>
      <Text dimColor>
        {`tool ${approval.tool} · workspace ${workspace ?? 'server default (WORKSPACE_DIR)'}`}
      </Text>
      {blocks.map((block, index) => {
        const body = block.body || '(empty)'
        const oneLine = !body.includes('\n') && body.length + (block.label?.length ?? 0) + 2 <= inner
        return oneLine ? (
          <Box key={index} marginTop={index === 0 ? 1 : 0}>
            <Text>
              {block.label && <Text dimColor>{`${block.label}: `}</Text>}
              <Text color="cyan">{body}</Text>
            </Text>
          </Box>
        ) : (
          <Box key={index} flexDirection="column" marginTop={index === 0 ? 1 : 0}>
            {block.label && <Text dimColor>{block.label}</Text>}
            <Box paddingLeft={2}>
              <Text color="cyan">{clipTop(body, inner - 2, perBlock)}</Text>
            </Box>
          </Box>
        )
      })}
      {details.map((detail) => (
        <Text key={detail.label}>
          <Text dimColor>{`${detail.label}: `}</Text>
          {clipTop(detail.value, inner, 2)}
        </Text>
      ))}
      <Box marginTop={1}>
        {sending ? (
          <Text dimColor>Sending…</Text>
        ) : (
          <Text>
            <Text bold color="green">y</Text> yes · <Text bold color="green">a</Text>{` yes, and switch to ${PERMISSION_MODE_LABELS[alwaysMode]} · `}
            <Text bold color="red">n</Text> no · <Text dimColor>Esc stops the reply</Text>
          </Text>
        )}
      </Box>
    </Box>
  )
}

/** The first rows of a preview, with a note when the rest is cut. */
function clipTop(text: string, width: number, max: number): string {
  if (!Number.isFinite(max) || max < 1) max = 1
  if (!Number.isFinite(width) || width < 10) width = 10
  // The shared preview may already end with "… N more lines": count those too.
  const cut = text.match(/\n… (\d+) more lines$/)
  const body = cut ? text.slice(0, cut.index) : text
  const lines = body.split('\n').flatMap((line) => (line.length > width ? line.match(new RegExp(`.{1,${width}}`, 'g'))! : [line]))
  const hidden = Number(cut?.[1] ?? 0)
  if (lines.length <= max && !hidden) return text
  const kept = lines.length <= max ? lines : lines.slice(0, max - 1)
  return `${kept.join('\n')}\n… ${lines.length - kept.length + hidden} more lines`
}

/** Matching commands under the input while one is typed. */
export function Suggestions({ items, selected, max }: { items: Suggestion[]; selected: number; max: number }) {
  const start = Math.min(Math.max(0, selected - max + 1), Math.max(0, items.length - max))
  return (
    <Box flexDirection="column" paddingX={2}>
      {items.slice(start, start + max).map((item, index) => {
        const active = start + index === selected
        return (
          <Text key={item.completion}>
            <Text color={active ? 'cyan' : undefined} bold={active}>
              {(active ? '› ' : '  ') + `${item.label}${item.hint ? ` ${item.hint}` : ''}`.padEnd(20)}
            </Text>
            <Text dimColor>{item.description}</Text>
          </Text>
        )
      })}
      <Text dimColor>{'  ↑ ↓ choose · Tab complete · Enter run · Esc close'}</Text>
    </Box>
  )
}

/** One line of Basalt's figures, like the top of its console page. */
export function BasaltLine({ state, error }: { state: BasaltState | null; error: string }) {
  if (!state) return <Text dimColor>{error ? `Basalt: ${error}` : 'Basalt: connecting…'}</Text>
  const { status, decodingNow, decode, readingNow, prefill } = headline(state)
  const kv = state.live?.kv
  const gpus = state.hardware?.gpus ?? []
  return (
    <Text>
      <Text color={decodingNow || readingNow ? 'green' : 'gray'}>● </Text>
      <Text bold>Basalt</Text>
      <Text dimColor> {status}</Text>
      {' · '}
      <Text color={decodingNow ? 'green' : undefined}>{num(decode)} tok/s</Text>
      <Text dimColor> decode</Text>
      {' · '}
      {num(prefill, 0)} tok/s<Text dimColor> prompt</Text>
      {kv?.capacity_tokens ? ` · ctx ${compact(kv.used_tokens)}/${compact(kv.capacity_tokens)}` : ''}
      {gpus.map((g) => ` · GPU${gpus.length > 1 ? g.index : ''} ${int(g.util)}% ${gib(g.mem_used)}/${gib(g.mem_total)}`).join('')}
      {error ? <Text color="yellow"> · {error}</Text> : ''}
    </Text>
  )
}
