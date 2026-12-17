/**
 * Asks Strata directly whether it is up. The chat route checks this first, so that a stopped model gives
 * a clear message and nothing half-finished is saved.
 */
import 'server-only'

export const MODEL_OFFLINE = 'The AI model is offline. Start Strata on the PC, then try again.'

export async function isModelReachable(): Promise<boolean> {
  try {
    const response = await fetch(`${process.env.LLM_BASE_URL}/models`, {
      headers: { authorization: `Bearer ${process.env.LLM_API_KEY || 'not-needed'}` },
      signal: AbortSignal.timeout(4000),
      cache: 'no-store',
    })
    return response.ok
  } catch {
    return false
  }
}
