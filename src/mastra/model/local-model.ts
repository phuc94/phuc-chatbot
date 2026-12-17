/**
 * The language model that agents use: Strata on this PC, through its OpenAI-compatible API.
 *
 * Mastra's model router accepts any such server as an id plus a base URL, so switching model or
 * server is a change in .env. See docs/07-model-provider.md.
 */
import { env } from '../config/env.ts'

export const localModel = {
  // "strata" is only a label. It shows up in logs and is the key for `providerOptions`.
  id: `strata/${env.llmModel}` as const,
  url: env.llmBaseUrl,
  // Mastra does not read a key from the environment for a custom URL, so pass it here.
  apiKey: env.llmApiKey,
}
