import { fail, tooMany, withSession } from '@/server/http'
import { isThreadId } from '@/shared/ids'
import { isModelReachable, MODEL_OFFLINE } from '@/server/model-health'
import { rateLimit } from '@/server/rate-limit'
import { activeRun, followRun, startRun } from '@/server/runs'
import { threadState } from '@/server/threads'
import { MAX_MESSAGE_LENGTH } from '@/shared/types'

export const POST = withSession(async (request) => {
  const wait = rateLimit(request, 'chat')
  if (wait) return tooMany(wait)

  const body = (await request.json().catch(() => null)) as { threadId?: unknown; message?: unknown } | null
  const threadId = body?.threadId
  const message = typeof body?.message === 'string' ? body.message.trim() : ''
  if (!isThreadId(threadId) || !message) return fail(400, 'Write a message first.')
  if (message.length > MAX_MESSAGE_LENGTH) {
    return fail(413, `That message is too long. The limit is ${MAX_MESSAGE_LENGTH.toLocaleString('en')} characters.`)
  }
  if ((await threadState(threadId)) === 'foreign') return fail(404, 'This chat no longer exists.')
  if (!(await isModelReachable())) return fail(503, MODEL_OFFLINE)
  if (activeRun(threadId)) return fail(409, 'This chat is still answering. Wait for it, or stop it first.')

  return followRun(startRun(threadId, message))
})
