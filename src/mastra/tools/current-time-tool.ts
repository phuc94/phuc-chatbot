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
