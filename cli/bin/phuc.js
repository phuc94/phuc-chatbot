#!/usr/bin/env node
// The `phuc` command. It runs the TypeScript source directly through tsx, so there is no build step:
// `npm run cli` in the project folder, or `phuc` anywhere after `npm link` in cli/.
import { join } from 'node:path'
import { register } from 'tsx/esm/api'

register({ tsconfig: join(import.meta.dirname, '..', 'tsconfig.json') })
await import('../src/main.tsx')
