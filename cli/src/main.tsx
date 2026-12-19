/**
 * Entry point of the `phuc` command: reads the options, signs in, then opens the chat or answers once.
 */
import { parseArgs } from 'node:util'
import { render } from 'ink'
import { messageOf } from '@phuc/shared/api'
import { isThreadId } from '@phuc/shared/ids'
import { isPermissionMode, PERMISSION_MODES } from '@phuc/shared/permissions'
import { isThinkingEffort, THINKING_EFFORTS } from '@phuc/shared/types'
import { startMouse } from './mouse.ts'
import { App } from './app.tsx'
import { connect } from './client.ts'
import { savedEffort, savedMode, serverUrl, workspaceFolder } from './config.ts'
import { runOnce } from './oneshot.ts'

const HELP = `phuc: chat with your assistant in the terminal

Usage
  phuc                         open the chat
  phuc "question"              answer once and exit (for scripts)
  phuc "summarize" < file.txt  the piped text is added after the question

Options
  -c, --chat <id>        continue a saved chat (a one-shot reply prints its id)
  -e, --effort <level>   thinking effort: ${THINKING_EFFORTS.join(', ')}
  -m, --mode <mode>      permission mode: ask, edits (accept file edits), auto (allow all), plan (read-only)
  -w, --workspace <dir>  folder the assistant works in for files and commands ("." = here)
      --thinking         one-shot only: print the model's thinking to stderr
      --url <url>        web server address (default PHUC_URL, then http://127.0.0.1:3100)
  -h, --help             show this help

In the chat, type /help for commands.`

function fail(message: string): never {
  process.stderr.write(`${message}\n`)
  process.exit(1)
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = []
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks).toString('utf8')
}

const { values, positionals } = (() => {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        chat: { type: 'string', short: 'c' },
        effort: { type: 'string', short: 'e' },
        mode: { type: 'string', short: 'm' },
        workspace: { type: 'string', short: 'w' },
        thinking: { type: 'boolean' },
        url: { type: 'string' },
        help: { type: 'boolean', short: 'h' },
      },
    })
  } catch (error) {
    return fail(`${(error as Error).message}\nRun phuc --help for the options.`)
  }
})()

if (values.help) {
  process.stdout.write(`${HELP}\n`)
  process.exit(0)
}

if (values.chat !== undefined && !isThreadId(values.chat)) fail('That chat id is not valid. /threads in the chat shows them.')
if (values.effort !== undefined && !isThinkingEffort(values.effort)) fail(`Thinking effort must be one of: ${THINKING_EFFORTS.join(', ')}.`)
const effort = isThinkingEffort(values.effort) ? values.effort : savedEffort()
if (values.mode !== undefined && !isPermissionMode(values.mode)) fail(`Permission mode must be one of: ${PERMISSION_MODES.join(', ')}.`)
const mode = isPermissionMode(values.mode) ? values.mode : savedMode()

let workspace: string | undefined
try {
  workspace = values.workspace === undefined ? undefined : workspaceFolder(values.workspace)
} catch (error) {
  fail((error as Error).message)
}

const piped = !process.stdin.isTTY
const prompt = [positionals.join(' ').trim(), piped ? (await readStdin()).trim() : ''].filter(Boolean).join('\n\n')
if (piped && !prompt) fail('Nothing to send. Give a question, or pipe some text in.')

const url = serverUrl(values.url)
let api
try {
  api = await connect(url)
} catch (error) {
  fail(messageOf(error))
}

if (prompt) {
  const threadId = values.chat ?? crypto.randomUUID()
  process.exit(await runOnce({ api, threadId, prompt, effort, mode, workspace, showThinking: Boolean(values.thinking) }))
} else {
  // Full screen, like vim or less: the terminal's own content comes back when the CLI quits, and nothing of the
  // chat is left behind. /threads reopens a chat later.
  const app = render(
    <App
      api={api}
      url={url}
      initialThreadId={values.chat}
      initialEffort={effort}
      initialMode={mode}
      initialWorkspace={workspace}
    />,
    { exitOnCtrlC: false, alternateScreen: true, incrementalRendering: true },
  )
  const stopMouse = startMouse()
  await app.waitUntilExit()
  stopMouse()
  process.exit(0)
}
