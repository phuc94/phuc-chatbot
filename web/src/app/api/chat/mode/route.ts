import { isThreadId } from '@phuc/shared/ids'
import { isPermissionMode } from '@phuc/shared/permissions'
import { fail, withSession } from '@/server/http'
import { setRunMode } from '@/server/runs'

/** Switches the permission mode of the reply in progress, for example from the CLI's Shift+Tab. */
export const POST = withSession(async (request) => {
  const body = (await request.json().catch(() => null)) as { threadId?: unknown; mode?: unknown } | null
  if (!isThreadId(body?.threadId) || !isPermissionMode(body.mode)) return fail(400, 'Unknown request.')
  setRunMode(body.threadId, body.mode)
  return Response.json({ ok: true })
})
