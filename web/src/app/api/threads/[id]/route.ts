import { fail, withSession } from '@/server/http'
import { isThreadId } from '@phuc/shared/ids'
import { deleteThread, listMessages, threadState } from '@/server/threads'
import { activeRun, stopRun } from '@/server/runs'
import type { ThreadDetail } from '@phuc/shared/types'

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
  // The turn in progress is replayed from the run, so drop what Mastra has already stored of it: the
  // question, and the partial reply it saves while waiting for an approval.
  if (run) {
    const start = messages.findLastIndex((m) => m.role === 'user' && m.text === run.question)
    if (start !== -1) messages.splice(start)
  }
  return Response.json({ messages, pending: run?.question ?? null } satisfies ThreadDetail)
})

export const DELETE = withSession(async (_request, context: Context) => {
  const id = await ownThreadId(context)
  if (!id) return fail(404, 'This chat no longer exists.')
  await stopRun(id)
  await deleteThread(id)
  return Response.json({ ok: true })
})
