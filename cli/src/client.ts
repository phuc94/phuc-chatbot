/**
 * The CLI's connection to the web server: the shared API client with a login cookie, signing in when needed,
 * reading a reply to the end even if the connection drops, and following Basalt's live figures.
 */
import { ApiError, type ChatApi, createApi, LOST, readEvents, readServerEvents, UNREACHABLE } from '@phuc/shared/api'
import type { BasaltState } from '@phuc/shared/basalt'
import type { ChatEvent } from '@phuc/shared/types'
import { configuredPassword, saveCookie, savedCookie } from './config.ts'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const offline = (url: string) =>
  `Cannot reach the chat server at ${url}. Start it with "npm run dev" or "npm run start" in the project folder.`

/** Signs in with the saved cookie, or with the password when there is none or it has expired. */
export async function connect(url: string): Promise<ChatApi> {
  let cookie = savedCookie(url)
  const api = createApi({ baseUrl: url, headers: (): Record<string, string> => (cookie ? { cookie } : {}) })
  try {
    await api.listThreads()
    return api
  } catch (error) {
    if (error instanceof ApiError && error.message === UNREACHABLE) throw new ApiError(offline(url))
    if (!(error instanceof ApiError && error.status === 401)) throw error
  }
  cookie = await login(url)
  saveCookie(url, cookie)
  return api
}

async function login(url: string): Promise<string> {
  let password = configuredPassword()
  if (!password) {
    if (!process.stdin.isTTY) throw new ApiError('Set APP_PASSWORD in .env, or PHUC_PASSWORD, so the CLI can sign in.')
    password = await askHidden('Password for the chat server: ')
  }
  let response: Response
  try {
    response = await fetch(`${url}/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password }),
    })
  } catch {
    throw new ApiError(offline(url))
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new ApiError(body?.error ?? `Signing in failed (${response.status}).`, response.status)
  }
  const cookie = response.headers
    .getSetCookie()
    .map((header) => header.split(';')[0].trim())
    .find((pair) => /^[^=]+=.+/.test(pair))
  if (!cookie) throw new ApiError('The server did not send a login cookie.')
  return cookie
}

/** Reads a line without showing it, for the password. */
function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const { stdin, stderr } = process
    stderr.write(question)
    stdin.setRawMode(true)
    stdin.resume()
    stdin.setEncoding('utf8')
    let value = ''
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          stdin.off('data', onData)
          stdin.setRawMode(false)
          stdin.pause()
          stderr.write('\n')
          resolve(value)
          return
        }
        if (char === '\u0003') process.exit(130)
        if (char === '\u007f' || char === '\b') value = value.slice(0, -1)
        else value += char
      }
    }
    stdin.on('data', onData)
  })
}

/**
 * Reads a reply to the end. The reply runs on the server, so when the connection drops it is picked up again,
 * skipping the events already seen. Returns 'finished' when the reply ended while the CLI was away: the caller then
 * reads the saved chat.
 */
export async function readReply(
  api: ChatApi,
  threadId: string,
  response: Response,
  onEvent: (event: ChatEvent) => void,
): Promise<'done' | 'finished'> {
  let seen = 0
  const handle = (event: ChatEvent) => {
    seen++
    onEvent(event)
  }
  try {
    await readEvents(response, handle)
    return 'done'
  } catch {
    // Dropped: pick it up again below.
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    await sleep(1000 * (attempt + 1))
    let resumed: Response
    try {
      resumed = await api.follow(threadId)
    } catch {
      continue
    }
    if (resumed.status === 204) return 'finished'
    // The server sends the whole reply again from the start.
    let skip = seen
    try {
      await readEvents(resumed, (event) => (skip > 0 ? skip-- : handle(event)))
      return 'done'
    } catch {
      // Dropped again.
    }
  }
  throw new ApiError(LOST)
}

export type BasaltConnection = { state: BasaltState | null; error: string }

/** Follows Basalt's console snapshot (about once a second) until `signal` aborts, reconnecting after failures. */
export async function followBasalt(
  api: ChatApi,
  signal: AbortSignal,
  onChange: (connection: BasaltConnection) => void,
): Promise<void> {
  let state: BasaltState | null = null
  while (!signal.aborted) {
    try {
      const response = await api.request('/api/basalt/state', { signal, headers: { accept: 'text/event-stream' } })
      await readServerEvents(response, (event, data) => {
        if (event !== 'state') return
        try {
          state = JSON.parse(data) as BasaltState
          onChange({ state, error: '' })
        } catch {
          // One malformed frame: wait for the next.
        }
      })
      if (!signal.aborted) onChange({ state, error: 'Basalt closed the connection. Reconnecting…' })
    } catch (error) {
      if (signal.aborted) return
      onChange({ state, error: error instanceof Error ? error.message : String(error) })
    }
    await sleep(3000)
  }
}
