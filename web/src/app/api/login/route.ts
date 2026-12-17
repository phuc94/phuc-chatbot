import { fail, isForeign, tooMany } from '@/server/http'
import { rateLimit } from '@/server/rate-limit'
import { createSession, isLoginConfigured, passwordMatches } from '@/server/session'

export async function POST(request: Request) {
  if (isForeign(request)) return fail(403, 'This request came from another site.')
  const wait = rateLimit(request, 'login')
  if (wait) return tooMany(wait)
  if (!isLoginConfigured()) {
    return fail(503, 'Login is not set up. Set APP_PASSWORD and SESSION_SECRET in .env, then restart.')
  }

  const body: unknown = await request.json().catch(() => null)
  const password = body && typeof body === 'object' && 'password' in body ? body.password : null
  if (typeof password !== 'string' || password.length > 1000 || !passwordMatches(password)) {
    return fail(401, 'Wrong password.')
  }
  await createSession()
  return Response.json({ ok: true })
}
