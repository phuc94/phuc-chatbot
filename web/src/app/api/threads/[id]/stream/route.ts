import { withSession } from '@/server/http'
import { activeRun, followRun } from '@/server/runs'

/** Reconnects to a reply that is still being written. 204 means it has already finished. */
export const GET = withSession(async (_request, context: RouteContext<'/api/threads/[id]/stream'>) => {
  const { id } = await context.params
  const run = activeRun(id)
  return run ? followRun(run) : new Response(null, { status: 204 })
})
