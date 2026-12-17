/**
 * Tool registry. Tools are grouped into sets, and an agent takes a whole set.
 *
 * To add one: create tools/<name>.ts, then add it to a set below. Every agent using that set gets it.
 * For a specialised agent, make a new set and spread it into `tools`. See docs/05-adding-a-tool.md.
 */
import { currentTimeTool } from './current-time.ts'

/** Safe, everyday tools for any agent. */
export const generalTools = { currentTimeTool }

/** Every tool, registered in index.ts so that Mastra Studio can list and try them. */
export const tools = { ...generalTools }
