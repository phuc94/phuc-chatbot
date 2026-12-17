import { fail, withSession } from '@/server/http'
import { isThreadId } from '@/shared/ids'
import { deleteThread, listMessages, threadState } from '@/server/threads'
import { activeRun, stopRun } from '@/server/runs'
import type { ThreadDetail } from '@/shared/types'

type Context = RouteContext<'/api/threads/[id]'>

async function ownThreadId(context: Context): Promise<string | null> {
  const { id } = await context.params
  return isThreadId(id) && (await threadState(id)) === 'own' ? id : null
}

export const GET = withSession(async (_request, context: Context) => {
  const id = await ownThreadId(context)
  if (!id) return fail(404, 'This chat no longer exists.')

  const run = activeRun(id)
  const messages = await listMessages(id)
  // Mastra saves a turn when it ends, but drop the question here in case it is already stored.
  const last = messages.at(-1)
  if (run && last?.role === 'user' && last.text === run.question) messages.pop()
  return Response.json({ messages, pending: run?.question ?? null } satisfies ThreadDetail)
})

export const DELETE = withSession(async (_request, context: Context) => {
  const id = await ownThreadId(context)
  if (!id) return fail(404, 'This chat no longer exists.')
  await stopRun(id)
  await deleteThread(id)
  return Response.json({ ok: true })
})
