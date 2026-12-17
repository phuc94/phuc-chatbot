/**
 * Helpers shared by the API routes: error replies, and `withSession`, which every chat route is wrapped in.
 */
import 'server-only'
import { hasSession } from './session'

export function fail(status: number, message: string, headers?: HeadersInit): Response {
  return Response.json({ error: message }, { status, headers })
}

export function tooMany(seconds: number): Response {
  const wait = seconds > 90 ? `${Math.ceil(seconds / 60)} minutes` : `${seconds} seconds`
  return fail(429, `Too many attempts. Try again in ${wait}.`, { 'Retry-After': String(seconds) })
}

/** Browsers label where a request comes from. Only this site may change anything. */
export function isForeign(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site')
  return request.method !== 'GET' && site !== null && site !== 'same-origin' && site !== 'none'
}

/** Wraps a route handler so that it runs only with a valid session. */
export function withSession<Args extends unknown[]>(
  handler: (request: Request, ...args: Args) => Promise<Response>,
): (request: Request, ...args: Args) => Promise<Response> {
  return async (request, ...args) => {
    if (isForeign(request)) return fail(403, 'This request came from another site.')
    if (!(await hasSession())) return fail(401, 'Please sign in again.')
    try {
      return await handler(request, ...args)
    } catch (error) {
      console.error(`${request.method} ${new URL(request.url).pathname} failed:`, error)
      return fail(502, 'The chat server is not responding. Check that it is running, then try again.')
    }
  }
}
