/**
 * Browser side of the API. The client itself lives in @phuc/shared (shared/src/api.ts), which the CLI uses too.
 * Here it talks to this site, and an expired login goes back to the login page.
 */
import { createApi } from '@phuc/shared/api'

const client = createApi({ onUnauthorized: () => window.location.assign('/login') })

export const api = client.request
export const post = client.post
export { messageOf, readEvents } from '@phuc/shared/api'
