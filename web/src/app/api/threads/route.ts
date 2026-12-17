import { withSession } from '@/server/http'
import { listThreads } from '@/server/threads'

export const GET = withSession(async () => Response.json({ threads: await listThreads() }))
