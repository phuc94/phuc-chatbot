/**
 * The client side of the web server's API, used by the web app and the CLI: requests with readable errors, and
 * reading the reply stream line by line. It runs anywhere `fetch` does, so it holds no browser or Node code.
 * Each app passes what differs: the address, how it signs in, and what to do when the login has expired.
 */
import type { PermissionMode } from './permissions'
import type { ChatEvent, SendRequest, ThreadDetail, ThreadSummary } from './types'

export const UNREACHABLE = 'The server cannot be reached. Check your connection, then try again.'
export const LOST = 'The connection was lost. Reload the chat to see the full reply.'

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
  }
}

export type ApiOptions = {
  /** Where the web server is, such as http://127.0.0.1:3100. Empty for the web app itself. */
  baseUrl?: string
  /** Extra headers for every request, such as the CLI's login cookie. */
  headers?: () => Record<string, string>
  /** Runs on a 401 reply, before the request fails with "Please sign in again." */
  onUnauthorized?: () => void
}

export type ChatApi = ReturnType<typeof createApi>

export function createApi({ baseUrl = '', headers, onUnauthorized }: ApiOptions = {}) {
  async function request(path: string, init?: RequestInit): Promise<Response> {
    let response: Response
    try {
      response = await fetch(baseUrl + path, { ...init, headers: { ...headers?.(), ...init?.headers } })
    } catch {
      throw new ApiError(UNREACHABLE)
    }
    if (response.status === 401) {
      onUnauthorized?.()
      throw new ApiError('Please sign in again.', 401)
    }
    if (!response.ok) {
      const body = await response.json().catch(() => null)
      throw new ApiError(body?.error ?? 'Something went wrong. Try again.', response.status)
    }
    return response
  }

  const post = (path: string, body: unknown, init?: RequestInit) =>
    request(path, {
      ...init,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...init?.headers },
      body: JSON.stringify(body),
    })

  return {
    request,
    post,
    listThreads: async (): Promise<ThreadSummary[]> => (await (await request('/api/threads')).json()).threads,
    getThread: async (id: string): Promise<ThreadDetail> => (await request(`/api/threads/${id}`)).json(),
    deleteThread: (id: string) => request(`/api/threads/${id}`, { method: 'DELETE' }),
    /** Starts a reply. Read it with readEvents. */
    send: (body: SendRequest, signal?: AbortSignal) => post('/api/chat', body, { signal }),
    /** Picks up a reply still being written. Status 204 means it has already finished. */
    follow: (id: string, signal?: AbortSignal) => request(`/api/threads/${id}/stream`, { signal }),
    stop: (id: string) => post('/api/chat/stop', { threadId: id }),
    /** The reply continues in the stream that is already open, so this only sends the answer. */
    decide: (id: string, toolCallId: string, approved: boolean) =>
      post('/api/chat/approve', { threadId: id, toolCallId, approved }),
    /** Changes the permission mode of the reply being written. A waiting approval is answered by the new mode. */
    setMode: (id: string, mode: PermissionMode) => post('/api/chat/mode', { threadId: id, mode }),
  }
}

export const messageOf = (error: unknown) => (error instanceof ApiError ? error.message : LOST)

/** Throws when the stream ends before the reply does. */
export async function readEvents(response: Response, onEvent: (event: ChatEvent) => void): Promise<void> {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) throw new Error('The stream ended early')
    buffer += value
    const lines = buffer.split('\n')
    buffer = lines.pop()!
    for (const line of lines) {
      if (!line) continue
      const event = JSON.parse(line) as ChatEvent
      onEvent(event)
      if (event.type === 'done') return
    }
  }
}

/**
 * Reads a server-sent event stream, such as Basalt's console streams, and calls onEvent for each event.
 * Returns when the server closes the stream.
 */
export async function readServerEvents(
  response: Response,
  onEvent: (event: string, data: string) => void,
): Promise<void> {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  let event = 'message'
  let data: string[] = []
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return
    buffer += value
    const lines = buffer.split(/\r?\n/)
    buffer = lines.pop()!
    for (const line of lines) {
      if (line === '') {
        if (data.length) onEvent(event, data.join('\n'))
        event = 'message'
        data = []
      } else if (line.startsWith('event:')) event = line.slice(6).trim()
      else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
    }
  }
}
