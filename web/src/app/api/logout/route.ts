import { withSession } from '@/server/http'
import { clearSession } from '@/server/session'

export const POST = withSession(async () => {
  await clearSession()
  return Response.json({ ok: true })
})
