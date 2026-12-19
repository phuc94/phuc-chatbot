/**
 * Replies in progress. A reply is read from Mastra here, on the server, and the browser only follows along.
 * So it keeps going when the browser disconnects (a locked phone, a reload), and can be picked up again.
 *
 * startRun    asks the agent and collects its events
 * followRun   sends those events to a browser, from the beginning
 * stopRun     tells Mastra to stop generating
 * decideRun   approves or declines a file change or command the agent waits on
 * setRunMode  changes the permission mode of a reply in progress
 *
 * When the agent asks for approval, Mastra ends the stream and saves the run. The run stays here, paused,
 * until the user decides. Mastra then continues it as a new stream, which is added to the same run.
 *
 * The permission mode (shared/src/permissions.ts) can answer instead of the user: `auto` allows, `plan` declines,
 * `edits` allows file edits. Those answers still go out as approval events, marked `auto`.
 */
import 'server-only'
import { randomUUID } from 'node:crypto'
import { autoDecision, PLAN_DECLINE_REASON, type PermissionMode } from '@phuc/shared/permissions'
import type { ChatEvent, ThinkingEffort } from '@phuc/shared/types'
import { AGENT_ID, harness, RESOURCE_ID } from './harness-client'
import { isModelReachable, MODEL_OFFLINE } from './model-health'

type Run = {
  id: string
  question: string
  /** Read by the agent from the request context (src/mastra/agents/assistant.ts). Kept for approvals too. */
  effort: ThinkingEffort
  /** The folder the CLI picked with /workspace. Unset means WORKSPACE_DIR. Kept for approvals too. */
  workspace?: string
  events: ChatEvent[]
  listeners: Set<(event: ChatEvent) => void>
  /** How approvals are answered. Can change while the reply runs (setRunMode). */
  mode: PermissionMode
  /** The tool call waiting for the user's decision, if any, and its tool. */
  waitingFor?: string
  waitingTool?: string
  /** True once Mastra has ended the stream for the approval, so the run can be continued. */
  paused?: boolean
  /** Text came, then a tool: the next text starts a new paragraph instead of running on. */
  breakBeforeText?: boolean
  hasText?: boolean
}

type AgentStream = Awaited<ReturnType<ReturnType<typeof harness.getAgent>['stream']>>

// By thread id. Kept on globalThis so every route shares one map, also after a dev reload.
const shared = globalThis as typeof globalThis & { activeRuns?: Map<string, Run> }
const runs = (shared.activeRuns ??= new Map())

export const activeRun = (threadId: string): Run | undefined => runs.get(threadId)

function titleFrom(question: string): string {
  const line = question.replace(/\s+/g, ' ').trim()
  return line.length > 60 ? `${line.slice(0, 59).trimEnd()}…` : line
}

const memoryOf = (threadId: string) => ({ thread: threadId, resource: RESOURCE_ID })

function emitTo(run: Run, event: ChatEvent) {
  run.events.push(event)
  for (const listener of run.listeners) listener(event)
}

function finish(threadId: string, run: Run, stopped: boolean) {
  runs.delete(threadId)
  emitTo(run, { type: 'done', stopped })
}

/**
 * Read by the agent for every model call of the run: the effort becomes Basalt's `reasoning_effort`, and
 * workspaceDir picks the folder for the file and command tools (src/mastra/workspace/workspace.ts).
 */
const contextOf = (run: Run) => ({
  thinkingEffort: run.effort,
  permissionMode: run.mode,
  ...(run.workspace && { workspaceDir: run.workspace }),
})

export function startRun(
  threadId: string,
  question: string,
  effort: ThinkingEffort,
  mode: PermissionMode,
  workspace?: string,
): Run {
  const run: Run = { id: randomUUID(), question, effort, mode, workspace, events: [], listeners: new Set() }
  runs.set(threadId, run)
  void pump(threadId, run, () =>
    harness.getAgent(AGENT_ID).stream(run.question, {
      runId: run.id,
      requestContext: contextOf(run),
      // Mastra adds the earlier messages itself. The title is used only when the thread is new.
      memory: { thread: { id: threadId, title: titleFrom(run.question) }, resource: RESOURCE_ID },
    }),
  )
  return run
}

async function pump(threadId: string, run: Run, open: () => Promise<AgentStream>): Promise<void> {
  const emit = (event: ChatEvent) => emitTo(run, event)
  let stopped = false
  let failed = false
  let outOfSteps = false

  try {
    const response = await open()
    await response.processDataStream({
      onChunk: async (chunk) => {
        if (chunk.type === 'start') emit({ type: 'start' })
        else if (chunk.type === 'reasoning-delta') emit({ type: 'reasoning', text: chunk.payload.text })
        else if (chunk.type === 'text-delta') {
          emit({ type: 'text', text: (run.breakBeforeText ? '\n\n' : '') + chunk.payload.text })
          run.breakBeforeText = false
          run.hasText = true
        } else if (chunk.type === 'tool-call') {
          emit({ type: 'tool', name: chunk.payload.toolName })
          run.breakBeforeText = run.hasText
        }
        else if (chunk.type === 'tool-call-approval') {
          run.waitingFor = chunk.payload.toolCallId
          run.waitingTool = chunk.payload.toolName
          emit({ type: 'approval', id: chunk.payload.toolCallId, tool: chunk.payload.toolName, args: chunk.payload.args })
        }
        // The reply ended while the model still wanted to use a tool: it used up its step budget.
        else if (chunk.type === 'finish') outOfSteps = chunk.payload.stepResult?.reason === 'tool-calls'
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

  if (outOfSteps && !run.waitingFor && !failed && !stopped) {
    emit({ type: 'text', text: '\n\n*I stopped here because this took too many steps. Say "continue" to let me go on.*' })
  }
  if (failed && !stopped) {
    const message = (await isModelReachable()) ? 'Something went wrong while answering. Try again.' : MODEL_OFFLINE
    emit({ type: 'error', message })
  }
  // Paused for approval: keep the run, and the browser's connection, until the user (or the mode) decides.
  if (run.waitingFor && !failed && !stopped) {
    run.paused = true
    decideByMode(threadId, run)
    return
  }
  finish(threadId, run, stopped)
}

/**
 * Continues a run that waits for approval. Returns false when there is nothing to decide, for example
 * because another tab already decided.
 */
export function decideRun(threadId: string, toolCallId: string, approved: boolean, auto = false): boolean {
  const run = runs.get(threadId)
  if (!run || run.waitingFor !== toolCallId) return false
  run.waitingFor = undefined
  run.waitingTool = undefined
  run.paused = false
  emitTo(run, { type: 'approval-decided', id: toolCallId, approved, ...(auto && { auto: true }) })
  const agent = harness.getAgent(AGENT_ID)
  const params = { runId: run.id, toolCallId, memory: memoryOf(threadId), requestContext: contextOf(run) }
  const reason =
    auto && run.mode === 'plan'
      ? PLAN_DECLINE_REASON
      : 'The user declined this. Do not try it another way; ask what they want instead.'
  void pump(threadId, run, () => (approved ? agent.approveToolCall(params) : agent.declineToolCall({ ...params, reason })))
  return true
}

/** Answers the waiting approval when the run's mode decides it. */
function decideByMode(threadId: string, run: Run) {
  if (!run.paused || !run.waitingFor || !run.waitingTool) return
  const decision = autoDecision(run.mode, run.waitingTool)
  if (decision !== null) decideRun(threadId, run.waitingFor, decision, true)
}

/** Changes how approvals are answered for the rest of this reply. One that is waiting is answered if the new mode can. */
export function setRunMode(threadId: string, mode: PermissionMode): void {
  const run = runs.get(threadId)
  if (!run) return
  run.mode = mode
  decideByMode(threadId, run)
}

/** Closing the connection is not enough: Mastra would let the model finish the reply. */
export async function stopRun(threadId: string): Promise<void> {
  const run = runs.get(threadId)
  if (!run) return
  // A paused run is not generating, so there is nothing to abort. Ending it leaves the change undone.
  if (run.waitingFor) finish(threadId, run, true)
  else await harness.getAgent(AGENT_ID).abortRun(run.id)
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
