/**
 * Limits how often one address may try to sign in or send a message. Counts are in memory and reset on restart.
 */
import 'server-only'

type Window = { count: number; resetAt: number }

// Kept on globalThis so every route shares one map, also after a dev reload.
const shared = globalThis as typeof globalThis & { rateLimits?: Map<string, Window> }
const windows = (shared.rateLimits ??= new Map())

const LIMITS = {
  login: { max: 10, windowMs: 15 * 60_000 },
  chat: { max: 20, windowMs: 60_000 },
}

/**
 * The server listens on 127.0.0.1 only, so outside traffic always comes through Cloudflare,
 * which sets this header itself. X-Forwarded-For is not used because a visitor can fake it.
 */
function clientIp(request: Request): string {
  return request.headers.get('cf-connecting-ip') ?? 'local'
}

/** Counts this request. Returns the seconds to wait when the limit is reached, otherwise 0. */
export function rateLimit(request: Request, name: keyof typeof LIMITS): number {
  const now = Date.now()
  if (windows.size > 5000) {
    for (const [key, entry] of windows) if (entry.resetAt <= now) windows.delete(key)
  }
  const { max, windowMs } = LIMITS[name]
  const key = `${name}:${clientIp(request)}`
  let entry = windows.get(key)
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs }
    windows.set(key, entry)
  }
  entry.count++
  return entry.count > max ? Math.ceil((entry.resetAt - now) / 1000) : 0
}
