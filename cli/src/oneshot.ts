/**
 * One question, one answer, for scripts: `phuc "summarize this" < notes.txt`.
 *
 * The reply goes to stdout as plain Markdown, so it can be piped or saved. Everything else (tools used, thinking
 * with --thinking, approvals, the chat id) goes to stderr. File changes and commands still need a yes: when stdin
 * is the keyboard the CLI asks, and when stdin is a pipe it declines them, since nobody can answer.
 */
import { createInterface } from 'node:readline/promises'
import { type ChatApi, messageOf } from '@phuc/shared/api'
import { autoDecision, PERMISSION_MODE_LABELS, type PermissionMode } from '@phuc/shared/permissions'
import { describeApproval, toolLabel } from '@phuc/shared/tools'
import type { ChatEvent, ThinkingEffort } from '@phuc/shared/types'
import { readReply } from './client.ts'

type Options = {
  api: ChatApi
  threadId: string
  prompt: string
  effort: ThinkingEffort
  mode: PermissionMode
  workspace?: string
  showThinking: boolean
}

const { stdout, stderr, stdin } = process
const style = (code: string, reset: string) => (text: string) => (stderr.isTTY ? `\x1b[${code}m${text}\x1b[${reset}m` : text)
const dim = style('2', '22')
const red = style('31', '39')
const bold = style('1', '22')

async function ask(question: string): Promise<boolean> {
  const rl = createInterface({ input: stdin, output: stderr })
  try {
    return /^y(es)?$/i.test((await rl.question(question)).trim())
  } finally {
    rl.close()
  }
}

/** Returns the exit code. */
export async function runOnce({ api, threadId, prompt, effort, mode, workspace, showThinking }: Options): Promise<number> {
  let response: Response
  try {
    response = await api.send({ threadId, message: prompt, effort, mode, workspace })
  } catch (error) {
    stderr.write(`${red(messageOf(error))}\n`)
    return 1
  }

  // Ctrl+C stops the reply on the server too, which would otherwise finish it.
  process.once('SIGINT', () => {
    void api
      .stop(threadId)
      .catch(() => {})
      .finally(() => process.exit(130))
  })

  let printed = ''
  let thinking = false
  let failed = false
  const endThinking = () => {
    if (thinking) stderr.write('\n')
    thinking = false
  }

  const onEvent = (event: ChatEvent) => {
    if (event.type === 'reasoning') {
      if (!showThinking) return
      if (!thinking) stderr.write(dim('Thinking: '))
      thinking = true
      stderr.write(dim(event.text))
    } else if (event.type === 'text') {
      endThinking()
      stdout.write(event.text)
      printed += event.text
    } else if (event.type === 'tool') {
      endThinking()
      if (printed && !printed.endsWith('\n')) stderr.write('\n')
      stderr.write(dim(`· ${toolLabel(event.name)}\n`))
    } else if (event.type === 'approval') {
      endThinking()
      const description = describeApproval({ ...event, state: 'pending' })
      const decision = autoDecision(mode, event.tool)
      // The server answers this one by the mode: only say what happened.
      if (decision !== null) stderr.write(dim(`${decision ? '✓ Allowed' : '✗ Declined'} by ${PERMISSION_MODE_LABELS[mode]}: ${description.title}\n`))
      else void decide(event.id, description)
    } else if (event.type === 'error') {
      endThinking()
      failed = true
      stderr.write(`\n${red(event.message)}\n`)
    }
  }

  async function decide(toolCallId: string, { title, blocks, details }: ReturnType<typeof describeApproval>) {
    stderr.write(`\n${bold(`Permission needed: ${title}`)}\n`)
    for (const block of blocks) {
      if (block.label) stderr.write(dim(`${block.label}:\n`))
      stderr.write(`${block.body || '(empty)'}\n`)
    }
    for (const detail of details) stderr.write(`${dim(`${detail.label}:`)} ${detail.value}\n`)
    let approved = false
    if (stdin.isTTY) approved = await ask('Allow this? [y/N] ')
    else stderr.write(dim('Declined, because stdin is a pipe and nobody can answer. Use --mode edits or --mode auto to allow.\n'))
    await api.decide(threadId, toolCallId, approved).catch((error) => stderr.write(`${red(messageOf(error))}\n`))
  }

  try {
    const result = await readReply(api, threadId, response, onEvent)
    if (result === 'finished') {
      const reply = (await api.getThread(threadId)).messages.at(-1)
      if (reply?.role === 'assistant' && reply.text.startsWith(printed)) {
        stdout.write(reply.text.slice(printed.length))
        printed = reply.text
      }
    }
  } catch (error) {
    stderr.write(`\n${red(messageOf(error))}\n`)
    return 1
  }
  if (printed && !printed.endsWith('\n')) stdout.write('\n')
  if (stderr.isTTY) stderr.write(dim(`Chat saved. Continue it with: phuc -c ${threadId}\n`))
  return failed ? 1 : 0
}
