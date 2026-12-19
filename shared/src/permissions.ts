/**
 * Permission modes: how file changes and commands that wait for approval are answered.
 *
 *   ask    every one waits for your yes (the default)
 *   edits  file edits are allowed by themselves; commands and deleting still ask
 *   auto   everything is allowed by itself
 *   plan   nothing changes: every change is declined, and the agent is told to plan instead
 *
 * The web server applies the mode (web/src/server/runs.ts), so it works the same in the browser and the CLI, and
 * keeps working when the page or the terminal disconnects. Modes only matter while WORKSPACE_APPROVAL is on.
 */

export const PERMISSION_MODES = ['ask', 'edits', 'auto', 'plan'] as const
export type PermissionMode = (typeof PERMISSION_MODES)[number]
export const DEFAULT_PERMISSION_MODE: PermissionMode = 'ask'

export const PERMISSION_MODE_LABELS: Record<PermissionMode, string> = {
  ask: 'Ask every time',
  edits: 'Accept edits',
  auto: 'Auto (allow all)',
  plan: 'Plan (read-only)',
}

export const PERMISSION_MODE_DESCRIPTIONS: Record<PermissionMode, string> = {
  ask: 'Every file change and command waits for your yes',
  edits: 'File edits run by themselves; commands and deleting still ask',
  auto: 'Everything runs without asking. Only for work you can undo',
  plan: 'Nothing is changed or run; the assistant reads and plans',
}

export const isPermissionMode = (value: unknown): value is PermissionMode =>
  (PERMISSION_MODES as readonly unknown[]).includes(value)

/** Writing and editing files in the workspace. Deleting and commands are not edits: they always ask in `edits`. */
const EDIT_TOOLS = new Set([
  'mastra_workspace_write_file',
  'mastra_workspace_edit_file',
  'mastra_workspace_apply_patch',
  'mastra_workspace_mkdir',
])

/** true allows the tool call, false declines it, null asks the user. */
export function autoDecision(mode: PermissionMode, tool: string): boolean | null {
  if (mode === 'auto') return true
  if (mode === 'plan') return false
  if (mode === 'edits' && EDIT_TOOLS.has(tool)) return true
  return null
}

export const PLAN_DECLINE_REASON =
  'Plan mode is on, so nothing may be changed or run. Do not try another way. Describe the steps you would take, ' +
  'with the exact edits and commands, and the user will switch modes to let you carry them out.'

/** The next mode for Shift+Tab in the CLI. */
export const nextPermissionMode = (mode: PermissionMode): PermissionMode =>
  PERMISSION_MODES[(PERMISSION_MODES.indexOf(mode) + 1) % PERMISSION_MODES.length]
