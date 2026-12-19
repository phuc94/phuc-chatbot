/**
 * Tool registry. Tools are grouped into sets, and an agent takes a whole set.
 *
 * To add one: create tools/<name>.ts, then add it to a set below. Every agent using that set gets it.
 * For a specialised agent, make a new set and spread it into `tools`. See docs/05-adding-a-tool.md.
 */
import { currentTimeTool } from './current-time.ts'
import { readWebPageTool } from './read-web-page.ts'
import { webSearchAvailable, webSearchTool } from './web-search.ts'

/** Safe, everyday tools for any agent. */
export const generalTools = { currentTimeTool }

/**
 * Tools that read the public web. Web search is only offered once a search provider is set in .env.
 * The browser tools are not here: an agent gets them with `browser` (see browser/browser.ts).
 */
export const webTools = { ...(webSearchAvailable && { webSearchTool }), readWebPageTool }

/** Every tool, registered in index.ts so that Mastra Studio can list and try them. */
export const tools = { ...generalTools, ...webTools }
