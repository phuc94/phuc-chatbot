/**
 * Entry point of the harness. `mastra dev` and `mastra build` look for the `mastra` export here.
 *
 * This file only puts the parts together. To add something, go to the folder it belongs to:
 * agents/index.ts and tools/index.ts are the registries.
 */
import { Mastra } from '@mastra/core'
import { agents } from './agents/index.ts'
import { serverConfig } from './server/server-config.ts'
import { storage } from './storage/storage.ts'
import { tools } from './tools/index.ts'

export const mastra = new Mastra({
  agents,
  tools,
  storage,
  // Do not shorten this to `server`. `mastra dev` copies the value into a variable with that name,
  // which would then refer to itself and stop the start.
  server: serverConfig,
})
