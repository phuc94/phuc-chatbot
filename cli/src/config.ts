/**
 * Where the CLI finds the web server and its password, and what it remembers between runs.
 *
 * The CLI lives in the project folder, so it reads the same .env as the servers: APP_PASSWORD signs in without a
 * prompt. Environment variables win over .env. The login cookie, thinking effort and permission mode are kept in
 * ~/.phuc/, so a script that calls `phuc` many times does not sign in every time.
 */
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseEnv } from 'node:util'
import { DEFAULT_PERMISSION_MODE, isPermissionMode, type PermissionMode } from '@phuc/shared/permissions'
import { DEFAULT_THINKING_EFFORT, isThinkingEffort, type ThinkingEffort } from '@phuc/shared/types'

export const PROJECT_ROOT = join(import.meta.dirname, '..', '..')
const STATE_DIR = join(homedir(), '.phuc')
const STATE_FILE = join(STATE_DIR, 'cli.json')

function dotEnv(): Record<string, string | undefined> {
  try {
    return parseEnv(readFileSync(join(PROJECT_ROOT, '.env'), 'utf8'))
  } catch {
    return {}
  }
}

const fileEnv = dotEnv()
const setting = (name: string) => process.env[name]?.trim() || fileEnv[name]?.trim() || undefined

/** The web app on this PC, as `npm run dev` and `npm run start` serve it. */
export const DEFAULT_URL = 'http://127.0.0.1:3100'

export const serverUrl = (flag?: string) => (flag || setting('PHUC_URL') || DEFAULT_URL).replace(/\/+$/, '')

/** PHUC_PASSWORD for a server on another PC, otherwise this project's APP_PASSWORD. */
export const configuredPassword = () => setting('PHUC_PASSWORD') ?? setting('APP_PASSWORD')

/**
 * The folder the user ran the command in. `npm run cli` starts the CLI in the project folder and keeps the real one
 * in INIT_CWD, so `/workspace .` still means the folder the user was in.
 */
export const startFolder = () => process.env.INIT_CWD || process.cwd()

/** "." or a relative path starts at the folder the command was run in. */
export function workspaceFolder(input: string): string {
  const dir = resolve(startFolder(), input)
  let ok = false
  try {
    ok = statSync(dir).isDirectory()
  } catch {
    // Missing.
  }
  if (!ok) throw new Error(`${dir} is not a folder.`)
  return dir
}

type Saved = { effort?: string; mode?: string; cookies?: Record<string, string> }

function load(): Saved {
  try {
    return JSON.parse(readFileSync(STATE_FILE, 'utf8')) as Saved
  } catch {
    return {}
  }
}

function save(change: (saved: Saved) => Saved) {
  try {
    mkdirSync(STATE_DIR, { recursive: true })
    // Owner-only where the system supports it: the cookie is as good as the password for 30 days.
    writeFileSync(STATE_FILE, JSON.stringify(change(load()), null, 2), { mode: 0o600 })
  } catch {
    // Nothing is remembered, and the next run signs in again.
  }
}

export const savedCookie = (url: string) => load().cookies?.[url]
export const saveCookie = (url: string, cookie: string | undefined) =>
  save((saved) => {
    const cookies = { ...saved.cookies }
    if (cookie) cookies[url] = cookie
    else delete cookies[url]
    return { ...saved, cookies }
  })

export function savedEffort(): ThinkingEffort {
  const effort = load().effort
  return isThinkingEffort(effort) ? effort : DEFAULT_THINKING_EFFORT
}
export const saveEffort = (effort: ThinkingEffort) => save((saved) => ({ ...saved, effort }))

export function savedMode(): PermissionMode {
  const mode = load().mode
  return isPermissionMode(mode) ? mode : DEFAULT_PERMISSION_MODE
}
export const saveMode = (mode: PermissionMode) => save((saved) => ({ ...saved, mode }))
