/**
 * Replies in progress. A reply is read from Mastra here, on the server, and the browser only follows along.
 * So it keeps going when the browser disconnects (a locked phone, a reload), and can be picked up again.
 *
 * startRun    asks the agent and collects its events
 * followRun   sends those events to a browser, from the beginning
 * stopRun     tells Mastra to stop generating
 */
import 'server-only'
import { randomUUID } from 'node:crypto'
import type { ChatEvent } from '@/shared/types'
import { AGENT_ID, harness, RESOURCE_ID } from './harness-client'
import { isModelReachable, MODEL_OFFLINE } from './model-health'

type Run = {
  id: string
  question: string
  events: ChatEvent[]
  listeners: Set<(event: ChatEvent) => void>
}

// By thread id. Kept on globalThis so every route shares one map, also after a dev reload.
const shared = globalThis as typeof globalThis & { activeRuns?: Map<string, Run> }
const runs = (shared.activeRuns ??= new Map())

export const activeRun = (threadId: string): Run | undefined => runs.get(threadId)

function titleFrom(question: string): string {
  const line = question.replace(/\s+/g, ' ').trim()
  return line.length > 60 ? `${line.slice(0, 59).trimEnd()}…` : line
}

export function startRun(threadId: string, question: string): Run {
  const run: Run = { id: randomUUID(), question, events: [], listeners: new Set() }
  runs.set(threadId, run)
  void pump(threadId, run)
  return run
}

async function pump(threadId: string, run: Run): Promise<void> {
  const emit = (event: ChatEvent) => {
    run.events.push(event)
    for (const listener of run.listeners) listener(event)
  }
  let stopped = false
  let failed = false

  try {
    const response = await harness.getAgent(AGENT_ID).stream(run.question, {
      runId: run.id,
      // Mastra adds the earlier messages itself. The title is used only when the thread is new.
      memory: { thread: { id: threadId, title: titleFrom(run.question) }, resource: RESOURCE_ID },
    })
    await response.processDataStream({
      onChunk: async (chunk) => {
        if (chunk.type === 'start') emit({ type: 'start' })
        else if (chunk.type === 'reasoning-delta') emit({ type: 'reasoning', text: chunk.payload.text })
        else if (chunk.type === 'text-delta') emit({ type: 'text', text: chunk.payload.text })
        else if (chunk.type === 'tool-call') emit({ type: 'tool', name: chunk.payload.toolName })
        else if (chunk.type === 'abort') stopped = true
        else if (chunk.type === 'error') {
          failed = true
          console.error(`Reply failed in thread ${threadId}:`, chunk.payload.error)
        }
      },
    })
  } catch (error) {
    failed = true
    console.error(`Reply failed in thread ${threadId}:`, error)
  }

  if (failed && !stopped) {
    const message = (await isModelReachable()) ? 'Something went wrong while answering. Try again.' : MODEL_OFFLINE
    emit({ type: 'error', message })
  }
  runs.delete(threadId)
  emit({ type: 'done', stopped })
}

/** Closing the connection is not enough: Mastra would let the model finish the reply. */
export async function stopRun(threadId: string): Promise<void> {
  const run = runs.get(threadId)
  if (run) await harness.getAgent(AGENT_ID).abortRun(run.id)
}

/** Everything the run has produced so far, then the rest as it arrives. */
export function followRun(run: Run): Response {
  const encoder = new TextEncoder()
  let cleanup = () => {}

  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: ChatEvent) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
        if (event.type === 'done') {
          cleanup()
          controller.close()
        }
      }
      // Cloudflare closes a connection that stays silent, and a long prompt can take a while.
      const heartbeat = setInterval(() => controller.enqueue(encoder.encode('\n')), 15_000)
      cleanup = () => {
        clearInterval(heartbeat)
        run.listeners.delete(send)
      }
      run.listeners.add(send)
      for (const event of [...run.events]) send(event)
    },
    cancel() {
      cleanup()
    },
  })

  return new Response(body, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
    },
  })
}
