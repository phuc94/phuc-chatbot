/**
 * The connection to the Mastra harness. All traffic to it goes through this client, on the server only,
 * so the browser never needs to reach Mastra.
 */
import 'server-only'
import { MastraClient } from '@mastra/client-js'

/** Must match an agent id in src/mastra/agents. */
export const AGENT_ID = 'assistant'
/** There is one user, so every conversation belongs to the same owner in Mastra's memory. */
export const RESOURCE_ID = 'owner'

export const harness = new MastraClient({
  baseUrl: process.env.MASTRA_URL || 'http://127.0.0.1:4111',
  retries: 1,
})
