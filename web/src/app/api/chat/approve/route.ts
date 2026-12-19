import { fail, withSession } from '@/server/http'
import { isThreadId } from '@phuc/shared/ids'
import { decideRun } from '@/server/runs'

/** The user's answer to a file change or command the agent waits on. The reply goes on in the open stream. */
export const POST = withSession(async (request) => {
  const body = (await request.json().catch(() => null)) as { threadId?: unknown; toolCallId?: unknown; approved?: unknown } | null
  if (!isThreadId(body?.threadId) || typeof body.toolCallId !== 'string' || typeof body.approved !== 'boolean') {
    return fail(400, 'Unknown request.')
  }
  if (!decideRun(body.threadId, body.toolCallId, body.approved)) return fail(409, 'This was already decided.')
  return Response.json({ ok: true })
})
