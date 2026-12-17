import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTypescript from 'eslint-config-next/typescript'

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  {
    // Signing in and out reloads the page on purpose, so that no chat stays in memory.
    rules: { '@next/next/no-location-assign-relative-destination': 'off' },
  },
  globalIgnores(['.next/**', 'next-env.d.ts']),
])
