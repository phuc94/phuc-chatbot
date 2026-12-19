/**
 * The only place in the harness that reads environment variables. Other files import `env`.
 *
 * A missing required setting stops the start with a clear message, rather than failing on the first chat.
 * Every variable is described in docs/03-configuration.md.
 */
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

function required(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) {
    throw new Error(`Missing environment variable ${name}. Copy .env.example to .env and fill it in.`)
  }
  return value
}

/**
 * Mastra runs the code from src/mastra/public in dev and from .mastra/output in production, so a relative
 * path would point to different places. Look upwards for the project folder instead.
 */
function projectRoot(): string {
  let dir = process.cwd()
  while (!existsSync(join(dir, 'src', 'mastra', 'index.ts'))) {
    const parent = dirname(dir)
    if (parent === dir) return process.cwd()
    dir = parent
  }
  return dir
}

/**
 * Resolves `file:./mastra_db/x.db` against the project folder and creates the folder, because libSQL
 * does not create missing folders. Absolute paths and remote URLs stay as they are.
 */
function databaseUrl(url: string): string {
  if (!url.startsWith('file:.')) return url
  const file = resolve(projectRoot(), url.slice('file:'.length))
  mkdirSync(dirname(file), { recursive: true })
  return `file:${file.replaceAll('\\', '/')}`
}

const optional = (name: string) => process.env[name]?.trim() || undefined

export const env = {
  llmBaseUrl: required('LLM_BASE_URL'),
  llmModel: required('LLM_MODEL'),
  llmApiKey: process.env.LLM_API_KEY?.trim() || 'not-needed',
  databaseUrl: databaseUrl(required('DATABASE_URL')),
  host: process.env.HOST?.trim() || '127.0.0.1',
  port: Number(process.env.PORT) || 4111,

  // Web tools (docs/03-configuration.md). Web search works once one search provider is set.
  tavilyApiKey: optional('TAVILY_API_KEY'),
  braveApiKey: optional('BRAVE_API_KEY'),
  searxngUrl: optional('SEARXNG_URL'),
  /** Chrome or Edge for the browser tools. Empty: Playwright's Chromium, then the installed Chrome or Edge. */
  browserExecutablePath: optional('BROWSER_EXECUTABLE_PATH'),
  /** `false` shows the browser window, to watch what the assistant does. */
  browserHeadless: process.env.BROWSER_HEADLESS?.trim().toLowerCase() !== 'false',

  // Code workspace (docs/03-configuration.md).
  /** The folder the agent reads, edits and runs code in. Relative paths start at the project folder. */
  workspaceDir: resolve(projectRoot(), optional('WORKSPACE_DIR') ?? 'workspace'),
  /** `false` lets the agent edit files and run commands without asking. Only for a folder you can lose. */
  workspaceApproval: process.env.WORKSPACE_APPROVAL?.trim().toLowerCase() !== 'false',
}
