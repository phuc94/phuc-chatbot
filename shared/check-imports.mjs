// Keeps shared/ usable by both apps: no React, Next.js or Node-only modules, and no browser-only globals.
// Run with: npm run lint
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const NODE_BUILTINS = new Set([
  'assert', 'buffer', 'child_process', 'crypto', 'dns', 'events', 'fs', 'http', 'https', 'net', 'os', 'path',
  'process', 'readline', 'stream', 'tty', 'url', 'util', 'worker_threads', 'zlib',
])
const BANNED_IMPORT = (name) =>
  name.startsWith('node:') ||
  NODE_BUILTINS.has(name.split('/')[0]) ||
  /^(react|react-dom|next|ink|server-only)(\/|$)/.test(name)
const BANNED_GLOBAL = /\b(window|document|localStorage|sessionStorage|navigator|process|Buffer|require|__dirname)\b/

const dir = join(import.meta.dirname, 'src')
let problems = 0
for (const file of readdirSync(dir, { recursive: true })) {
  if (!/\.tsx?$/.test(file)) continue
  const lines = readFileSync(join(dir, file), 'utf8').split('\n')
  lines.forEach((line, index) => {
    const code = line.replace(/\/\/.*$/, '').replace(/^\s*\*.*$/, '').replace(/'[^']*'|"[^"]*"|`[^`]*`/g, (m) =>
      /^\s*(import|export)\b/.test(line) ? m : "''",
    )
    const where = `shared/src/${file.replaceAll('\\', '/')}:${index + 1}`
    for (const [, name] of line.matchAll(/(?:from|import)\s+['"]([^'"]+)['"]/g)) {
      if (BANNED_IMPORT(name)) {
        console.error(`${where}  imports ${name}, which only one app can use`)
        problems++
      }
    }
    const global = code.match(BANNED_GLOBAL)
    if (global && !/^\s*(import|export)\b.*from/.test(line)) {
      console.error(`${where}  uses ${global[1]}, which only one app has`)
      problems++
    }
  })
}
if (problems) process.exit(1)
console.log('shared/ imports only portable code.')
