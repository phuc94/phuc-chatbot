import { env } from './env.ts'

/** Shared by every agent. The `strata/` prefix is also the `providerOptions` key. */
export const localModel = {
  id: `strata/${env.llmModel}` as const,
  url: env.llmBaseUrl,
  apiKey: env.llmApiKey,
}
