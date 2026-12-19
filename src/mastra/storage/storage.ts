/**
 * Where conversations are saved: one local SQLite-compatible file, mastra_db/mastra.db by default.
 *
 * Registered in index.ts, and used by every agent's memory.
 */
import { LibSQLStore } from '@mastra/libsql'
import { env } from '../config/env.ts'

export const storage = new LibSQLStore({
  id: 'mastra-storage',
  url: env.databaseUrl,
})
