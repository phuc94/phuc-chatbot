/**
 * The only place in the harness that reads environment variables. Other files import `env`.
 *
 * A missing required setting stops the start with a clear message, rather than failing on the first chat.
 * Every variable is described in docs/03-configuration.md.
 */
import { existsSync } from 'node:fs'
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

/** Resolves `file:./x.db` against the project folder. Absolute paths and remote URLs stay as they are. */
function databaseUrl(url: string): string {
  if (!url.startsWith('file:.')) return url
  return `file:${resolve(projectRoot(), url.slice('file:'.length)).replaceAll('\\', '/')}`
}

export const env = {
  llmBaseUrl: required('LLM_BASE_URL'),
  llmModel: required('LLM_MODEL'),
  llmApiKey: process.env.LLM_API_KEY?.trim() || 'not-needed',
  databaseUrl: databaseUrl(required('DATABASE_URL')),
  host: process.env.HOST?.trim() || '127.0.0.1',
  port: Number(process.env.PORT) || 4111,
}
