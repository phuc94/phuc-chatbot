/**
 * Reaches the Basalt engine's own console data, so the web app can show the same figures as Basalt's page on
 * port 8080. The browser never talks to Basalt: these routes pass its streams through, behind the app's login.
 */
import 'server-only'
import { fail } from './http'

export const BASALT_OFFLINE = 'Basalt is not responding. Start it on the PC, and this page reconnects by itself.'

/** BASALT_URL when set, otherwise the address the chat model already uses (LLM_BASE_URL without its /v1). */
export function basaltUrl(): string {
  const explicit = process.env.BASALT_URL?.trim()
  if (explicit) return explicit.replace(/\/+$/, '')
  try {
    return new URL(process.env.LLM_BASE_URL ?? '').origin
  } catch {
    return 'http://127.0.0.1:8080'
  }
}

function authHeaders(): Record<string, string> {
  const key = process.env.LLM_API_KEY
  return key && key !== 'not-needed' ? { authorization: `Bearer ${key}` } : {}
}

/**
 * Opens one of Basalt's server-sent event streams and passes it through as it arrives. Closing the browser tab
 * aborts `signal`, which closes the upstream stream too (Basalt allows eight of each at a time).
 */
export async function proxyBasaltStream(path: string, signal: AbortSignal): Promise<Response> {
  let upstream: Response
  try {
    upstream = await fetch(`${basaltUrl()}${path}`, {
      headers: { ...authHeaders(), accept: 'text/event-stream' },
      signal,
      cache: 'no-store',
    })
  } catch {
    return fail(503, BASALT_OFFLINE)
  }
  if (!upstream.ok || !upstream.body) {
    await upstream.body?.cancel().catch(() => {})
    if (upstream.status === 401) return fail(502, 'Basalt refused the API key. Check LLM_API_KEY in .env.')
    if (upstream.status === 503) return fail(503, 'Basalt has too many console pages open. Close one and try again.')
    return fail(502, `Basalt answered ${upstream.status}.`)
  }
  return new Response(upstream.body, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      'x-accel-buffering': 'no',
    },
  })
}
