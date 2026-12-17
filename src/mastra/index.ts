import { Mastra } from '@mastra/core'
import { LibSQLStore } from '@mastra/libsql'
import { assistant } from './agents/assistant.ts'
import { env } from './config/env.ts'

export const mastra = new Mastra({
  agents: { assistant },
  storage: new LibSQLStore({
    id: 'mastra-storage',
    url: env.databaseUrl,
  }),
  server: {
    host: env.host,
    port: env.port,
  },
})
