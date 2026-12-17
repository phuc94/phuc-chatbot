/**
 * Browser side of the API: requests with readable errors, and reading the reply stream line by line.
 */
import type { ChatEvent } from '@/shared/types'

const UNREACHABLE = 'The server cannot be reached. Check your connection, then try again.'
const LOST = 'The connection was lost. Reload the chat to see the full reply.'

class ApiError extends Error {}

export async function api(path: string, init?: RequestInit): Promise<Response> {
  let response: Response
  try {
    response = await fetch(path, init)
  } catch {
    throw new ApiError(UNREACHABLE)
  }
  if (response.status === 401) {
    window.location.assign('/login')
    throw new ApiError('Please sign in again.')
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new ApiError(body?.error ?? 'Something went wrong. Try again.')
  }
  return response
}

export const post = (path: string, body: unknown) =>
  api(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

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
