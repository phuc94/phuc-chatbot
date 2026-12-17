import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

function required(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) {
    throw new Error(`Missing environment variable ${name}. Copy .env.example to .env and fill it in.`)
  }
  return value
}

/** Mastra changes the working directory in dev and in builds, so look upwards for the project folder. */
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
