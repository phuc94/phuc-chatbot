/**
 * Tells the model the current date and time, which it cannot know by itself.
 *
 * The model reads `description` and the `.describe()` texts to decide when and how to call a tool,
 * so they matter as much as the code. Also a good template for a new tool.
 */
import { createTool } from '@mastra/core/tools'
import { z } from 'zod'

export const currentTimeTool = createTool({
  id: 'get-current-time',
  description: 'Get the current date and time, optionally in a given IANA time zone.',
  inputSchema: z.object({
    timeZone: z.string().optional().describe('IANA time zone, e.g. "Asia/Ho_Chi_Minh". Defaults to the server time zone.'),
  }),
  outputSchema: z.object({
    timeZone: z.string(),
    dateTime: z.string(),
  }),
  execute: async ({ timeZone }) => {
    const zone = timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone
    const dateTime = new Intl.DateTimeFormat('en-GB', {
      dateStyle: 'full',
      timeStyle: 'long',
      timeZone: zone,
    }).format(new Date())
    return { timeZone: zone, dateTime }
  },
})
