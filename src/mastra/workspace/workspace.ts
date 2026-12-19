/**
 * A folder where the agent can read, write and run code: Mastra's Workspace with the local disk and shell.
 *
 * Everything happens in one folder (WORKSPACE_DIR, default ./workspace). The CLI's /workspace command can pick
 * another folder on this PC for its own replies (workspaceForRequest). Reading, listing and searching run
 * freely. Writing, editing, deleting and running commands wait for your approval in the chat, because the
 * model decides what to run, and a web page it read can try to steer that decision. See docs/03-configuration.md.
 *
 * Commands run on this PC with your user's rights, through Git Bash if it is installed, otherwise cmd.exe.
 * Only the folder limit applies to the file tools: a command you approve can reach anything you can.
 */
import { createHash } from 'node:crypto'
import { statSync } from 'node:fs'
import { isAbsolute, resolve } from 'node:path'
import { LocalFilesystem, LocalSandbox, Workspace, WORKSPACE_TOOLS } from '@mastra/core/workspace'
import { env } from '../config/env.ts'

const { FILESYSTEM, SANDBOX } = WORKSPACE_TOOLS

/**
 * What commands see of this PC's environment. Programs on Windows need these to start, but nothing from
 * .env is passed on, so a command cannot read the login password or keys.
 */
const PASSED_ENV = [
  'PATH', 'PATHEXT', 'SYSTEMROOT', 'SYSTEMDRIVE', 'WINDIR', 'COMSPEC', 'TEMP', 'TMP', 'HOME', 'USERPROFILE',
  'HOMEDRIVE', 'HOMEPATH', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'PROGRAMFILES', 'PROGRAMFILES(X86)',
  'COMMONPROGRAMFILES', 'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE', 'OS', 'LANG', 'TERM', 'USERNAME',
]
const commandEnv = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => PASSED_ENV.includes(name.toUpperCase())),
)

const approval = { requireApproval: env.workspaceApproval }

function createWorkspace(dir: string): Workspace {
  const isDefault = dir === env.workspaceDir
  return new Workspace({
    // Each folder is its own workspace in Mastra, so each needs its own id.
    id: isDefault ? 'code' : `code-${createHash('sha256').update(dir).digest('hex').slice(0, 12)}`,
    name: isDefault ? 'Code workspace' : `Code workspace (${dir})`,
    filesystem: new LocalFilesystem({ basePath: dir, contained: true }),
    sandbox: new LocalSandbox({
      workingDirectory: dir,
      env: { ...commandEnv, PYTHONIOENCODING: 'utf-8', FORCE_COLOR: '0', NO_COLOR: '1' },
      timeout: 120_000,
    }),
    tools: {
      // Reading is free; anything that changes the folder or runs code is approved first.
      [FILESYSTEM.WRITE_FILE]: { ...approval, requireReadBeforeWrite: true },
      [FILESYSTEM.EDIT_FILE]: { ...approval, requireReadBeforeWrite: true },
      [FILESYSTEM.APPLY_PATCH]: { ...approval, requireReadBeforeWrite: true },
      [FILESYSTEM.AST_EDIT]: { enabled: false },
      [FILESYSTEM.DELETE]: approval,
      [FILESYSTEM.MKDIR]: approval,
      [SANDBOX.EXECUTE_COMMAND]: { ...approval, maxOutputTokens: 4000 },
      [SANDBOX.KILL_PROCESS]: approval,
    },
  })
}

/** By folder, so every reply in the same folder shares one workspace. */
const workspaces = new Map<string, Workspace>()

function workspaceFor(dir: string): Workspace {
  let workspace = workspaces.get(dir)
  if (!workspace) {
    workspace = createWorkspace(dir)
    workspaces.set(dir, workspace)
  }
  return workspace
}

export const codeWorkspace = workspaceFor(env.workspaceDir)

/**
 * The workspace for one reply. The web server passes `workspaceDir` in the request context when the CLI picked a
 * folder with /workspace, after checking that it exists. Anything else, or a folder that has gone, gets WORKSPACE_DIR.
 */
export function workspaceForRequest(requested: unknown): Workspace {
  if (typeof requested !== 'string' || !isAbsolute(requested)) return codeWorkspace
  const dir = resolve(requested)
  try {
    if (!statSync(dir).isDirectory()) return codeWorkspace
  } catch {
    return codeWorkspace
  }
  return workspaceFor(dir)
}
