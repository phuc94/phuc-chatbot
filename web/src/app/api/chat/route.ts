import { stat } from 'node:fs/promises'
import { isAbsolute } from 'node:path'
import { fail, tooMany, withSession } from '@/server/http'
import { isThreadId } from '@phuc/shared/ids'
import { isModelReachable, MODEL_OFFLINE } from '@/server/model-health'
import { rateLimit } from '@/server/rate-limit'
import { activeRun, followRun, startRun } from '@/server/runs'
import { threadState } from '@/server/threads'
import { DEFAULT_PERMISSION_MODE, isPermissionMode } from '@phuc/shared/permissions'
import { DEFAULT_THINKING_EFFORT, isThinkingEffort, MAX_MESSAGE_LENGTH } from '@phuc/shared/types'

export const POST = withSession(async (request) => {
  const wait = rateLimit(request, 'chat')
  if (wait) return tooMany(wait)

  const body = (await request.json().catch(() => null)) as
    | { threadId?: unknown; message?: unknown; effort?: unknown; mode?: unknown; workspace?: unknown }
    | null
  const threadId = body?.threadId
  const message = typeof body?.message === 'string' ? body.message.trim() : ''
  if (!isThreadId(threadId) || !message) return fail(400, 'Write a message first.')
  const effort = body?.effort ?? DEFAULT_THINKING_EFFORT
  if (!isThinkingEffort(effort)) return fail(400, 'Unknown thinking effort.')
  const mode = body?.mode ?? DEFAULT_PERMISSION_MODE
  if (!isPermissionMode(mode)) return fail(400, 'Unknown permission mode.')
  if (message.length > MAX_MESSAGE_LENGTH) {
    return fail(413, `That message is too long. The limit is ${MAX_MESSAGE_LENGTH.toLocaleString('en')} characters.`)
  }
  const workspace = body?.workspace ?? undefined
  if (workspace !== undefined && !(await isFolder(workspace))) {
    return fail(400, 'The workspace must be the full path of a folder on the server PC.')
  }
  if ((await threadState(threadId)) === 'foreign') return fail(404, 'This chat no longer exists.')
  if (!(await isModelReachable())) return fail(503, MODEL_OFFLINE)
  if (activeRun(threadId)) return fail(409, 'This chat is still answering. Wait for it, or stop it first.')

  return followRun(startRun(threadId, message, effort, mode, workspace as string | undefined))
})

/** The CLI's /workspace folder. Mastra checks it again, since it runs on the same PC. */
async function isFolder(value: unknown): Promise<boolean> {
  if (typeof value !== 'string' || value.length > 1000 || !isAbsolute(value)) return false
  return (await stat(value).catch(() => null))?.isDirectory() ?? false
}
