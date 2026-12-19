/**
 * How tool calls read to people: a short label for each tool that ran, and what an approval would do.
 * Used by the web app's cards and the CLI's prompts, so both say the same thing.
 */
import type { Approval } from './types'

const TOOL_LABELS: Record<string, string> = {
  currentTimeTool: 'Checked the current time',
  webSearchTool: 'Searched the web',
  readWebPageTool: 'Read a web page',
  mastra_workspace_read_file: 'Read a file',
  mastra_workspace_list_files: 'Listed files',
  mastra_workspace_grep: 'Searched the code',
  mastra_workspace_file_stat: 'Checked a file',
  mastra_workspace_write_file: 'Wrote a file',
  mastra_workspace_edit_file: 'Edited a file',
  mastra_workspace_apply_patch: 'Edited files',
  mastra_workspace_delete: 'Deleted a file',
  mastra_workspace_mkdir: 'Created a folder',
  mastra_workspace_execute_command: 'Ran a command',
  mastra_workspace_get_process_output: 'Checked a running command',
  mastra_workspace_kill_process: 'Stopped a command',
}

/** The browser has many small tools (open, click, type…); show them as one line. */
export const toolLabel = (tool: string) => TOOL_LABELS[tool] ?? (tool.startsWith('browser_') ? 'Used the browser' : `Used ${tool}`)

const PREVIEW_LINES = 40

const text = (value: unknown) => (typeof value === 'string' ? value : value == null ? '' : JSON.stringify(value, null, 2))

export function clip(value: string) {
  const lines = value.split('\n')
  return lines.length > PREVIEW_LINES ? `${lines.slice(0, PREVIEW_LINES).join('\n')}\n… ${lines.length - PREVIEW_LINES} more lines` : value
}

export type ApprovalDescription = {
  title: string
  /** The main things to check: the command, the new content, the change. */
  blocks: { label?: string; body: string }[]
  /** The other inputs, short, such as a timeout or "in the background". */
  details: { label: string; value: string }[]
}

/** Inputs shown in blocks or the title, by tool, so the rest can be listed as details. */
const SHOWN: Record<string, string[]> = {
  mastra_workspace_execute_command: ['command', 'cwd', 'background'],
  mastra_workspace_write_file: ['path', 'content'],
  mastra_workspace_edit_file: ['path', 'old_string', 'new_string', 'replace_all'],
  mastra_workspace_apply_patch: ['patch'],
  mastra_workspace_delete: ['path', 'recursive'],
  mastra_workspace_mkdir: ['path'],
  mastra_workspace_kill_process: ['pid'],
}

const label = (key: string) => key.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()

/** What the tool would do, in words, and the details to check. */
export function describeApproval({ tool, args }: Approval): ApprovalDescription {
  const shown = SHOWN[tool]
  const details = shown
    ? Object.entries(args)
        .filter(([key, value]) => !shown.includes(key) && value !== undefined && value !== null && value !== '')
        .map(([key, value]) => ({ label: label(key), value: clip(text(value)) }))
    : []
  return { ...describeMain(tool, args), details }
}

function describeMain(tool: string, args: Record<string, unknown>): Omit<ApprovalDescription, 'details'> {
  const path = text(args.path)
  switch (tool) {
    case 'mastra_workspace_execute_command':
      return {
        title: args.background ? 'Start a background command' : 'Run a command',
        blocks: [
          { label: 'Command', body: text(args.command) },
          ...(args.cwd ? [{ label: 'In folder', body: text(args.cwd) }] : []),
        ],
      }
    case 'mastra_workspace_write_file':
      return { title: `Write ${path}`, blocks: [{ label: 'Content', body: clip(text(args.content)) }] }
    case 'mastra_workspace_edit_file':
      return {
        title: `Edit ${path}`,
        blocks: [
          { label: args.replace_all ? 'Replace every' : 'Replace', body: clip(text(args.old_string)) },
          { label: 'With', body: clip(text(args.new_string)) },
        ],
      }
    case 'mastra_workspace_apply_patch':
      return { title: 'Apply a patch', blocks: [{ label: 'Patch', body: clip(text(args.patch)) }] }
    case 'mastra_workspace_delete':
      return { title: `Delete ${path}${args.recursive ? ' and everything in it' : ''}`, blocks: [] }
    case 'mastra_workspace_mkdir':
      return { title: `Create the folder ${path}`, blocks: [] }
    case 'mastra_workspace_kill_process':
      return { title: `Stop process ${text(args.pid)}`, blocks: [] }
    default:
      return { title: `Use ${toolLabel(tool).replace(/^Used /, '')}`, blocks: [{ label: 'Input', body: clip(text(args)) }] }
  }
}
