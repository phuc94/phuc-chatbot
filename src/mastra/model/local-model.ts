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

/**
 * Basalt's `reasoning_effort` tiers that Qwen4 has its own instruction for. `none` turns thinking off; with none
 * given, Basalt uses the model's default (`high` for Qwen4). See docs/07-model-provider.md#thinking-effort.
 */
const THINKING_EFFORTS = ['none', 'low', 'high', 'xhigh'] as const
export type ThinkingEffort = (typeof THINKING_EFFORTS)[number]

/**
 * Provider options that make every model call send `reasoning_effort`. The web app picks the effort and passes it
 * in the request context as `thinkingEffort`. Anything else, or nothing, leaves the server's default.
 */
export function thinkingOptions(effort: unknown) {
  if (!(THINKING_EFFORTS as readonly unknown[]).includes(effort)) return undefined
  // The key is the label before the slash in `id`. The OpenAI-compatible client sends `reasoningEffort` as `reasoning_effort`.
  return { [localModel.id.split('/')[0]]: { reasoningEffort: effort as ThinkingEffort } }
}
