/**
 * Agent registry. Every agent listed here is served at /api/agents/<id> and shown in Mastra Studio.
 *
 * To add one: create agents/<name>.ts, then add it below. See docs/04-adding-an-agent.md.
 */
import { assistant } from './assistant.ts'

export const agents = { assistant }
