import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { NextConfig } from 'next'

// Both servers share the .env in the project folder. Next.js itself only looks in web/.
const envFile = join(import.meta.dirname, '..', '.env')
if (existsSync(envFile)) process.loadEnvFile(envFile)

// npm workspaces install packages in the project folder and link @phuc/shared from shared/, so Next.js must see
// the whole project, not only web/.
const projectRoot = join(import.meta.dirname, '..')

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // @phuc/shared is TypeScript source, compiled together with the app.
  transpilePackages: ['@phuc/shared'],
  turbopack: { root: projectRoot },
  outputFileTracingRoot: projectRoot,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'same-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ]
  },
}

export default nextConfig
