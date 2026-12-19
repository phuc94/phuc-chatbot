import { proxyBasaltStream } from '@/server/basalt'
import { withSession } from '@/server/http'

/** Basalt's combined console snapshot (rates, queue, requests, slots, hardware), about once a second. */
export const GET = withSession(async (request) => proxyBasaltStream('/api/state/stream', request.signal))
