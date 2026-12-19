import { fail, withSession } from '@/server/http'
import { isThreadId } from '@phuc/shared/ids'
import { stopRun } from '@/server/runs'

export const POST = withSession(async (request) => {
  const body = (await request.json().catch(() => null)) as { threadId?: unknown } | null
  if (!isThreadId(body?.threadId)) return fail(400, 'Unknown chat.')
  await stopRun(body.threadId)
  return Response.json({ ok: true })
})
