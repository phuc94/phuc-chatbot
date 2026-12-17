/**
 * Login for one user. The password comes from APP_PASSWORD, and a signed cookie remembers the login,
 * so there is no session table. Signed means the browser can hold the cookie but not change it.
 */
import 'server-only'
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'

const production = process.env.NODE_ENV === 'production'
const COOKIE = production ? '__Host-session' : 'session'
const MAX_AGE_SECONDS = 30 * 24 * 60 * 60

/** Login stays off until both values are set to something usable. */
export function isLoginConfigured(): boolean {
  return (process.env.APP_PASSWORD ?? '').length >= 12 && (process.env.SESSION_SECRET ?? '').length >= 32
}

function sha256(value: string): Buffer {
  return createHash('sha256').update(value).digest()
}

export function passwordMatches(candidate: string): boolean {
  // Hashing first gives both sides the same length, which timingSafeEqual needs.
  return isLoginConfigured() && timingSafeEqual(sha256(candidate), sha256(process.env.APP_PASSWORD!))
}

/** The password is part of the signed text, so changing it signs every device out. */
function sign(payload: string): string {
  return createHmac('sha256', process.env.SESSION_SECRET!)
    .update(`${payload}.${process.env.APP_PASSWORD}`)
    .digest('base64url')
}

export async function createSession(): Promise<void> {
  const payload = `${Date.now() + MAX_AGE_SECONDS * 1000}.${randomBytes(16).toString('base64url')}`
  const store = await cookies()
  store.set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: production,
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE_SECONDS,
  })
}

export async function clearSession(): Promise<void> {
  const store = await cookies()
  store.set(COOKIE, '', { httpOnly: true, secure: production, sameSite: 'lax', path: '/', maxAge: 0 })
}

export async function hasSession(): Promise<boolean> {
  const store = await cookies()
  const value = store.get(COOKIE)?.value
  if (!value || !isLoginConfigured()) return false

  const [expires, nonce, signature, ...rest] = value.split('.')
  if (!expires || !nonce || !signature || rest.length > 0) return false
  if (!timingSafeEqual(sha256(signature), sha256(sign(`${expires}.${nonce}`)))) return false
  return Number(expires) > Date.now()
}
