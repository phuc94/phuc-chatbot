import { proxyBasaltStream } from '@/server/basalt'
import { fail, withSession } from '@/server/http'

/** Basalt's console lines as they are printed. `after` resumes from the last line the page has. */
export const GET = withSession(async (request) => {
  const params = new URL(request.url).searchParams
  const query = new URLSearchParams()
  for (const name of ['after', 'instance'] as const) {
    const value = params.get(name)
    if (value === null) continue
    if (name === 'after' && !/^\d{1,12}$/.test(value)) return fail(400, 'after must be a line number.')
    if (name === 'instance' && !/^[\w-]{1,64}$/.test(value)) return fail(400, 'instance is not valid.')
    query.set(name, value)
  }
  const suffix = query.size ? `?${query}` : ''
  return proxyBasaltStream(`/api/logs/stream${suffix}`, request.signal)
})
