/**
 * Where the Mastra API listens.
 *
 * The API has no login, so it stays on 127.0.0.1. The web app on the same PC is its only client,
 * and that is where people sign in. Mastra's own default would listen on the whole network.
 */
import { env } from '../config/env.ts'

export const serverConfig = {
  host: env.host,
  port: env.port,
  // By default any website open in a browser on this PC could read the API, chats included.
  cors: false as const,
}
