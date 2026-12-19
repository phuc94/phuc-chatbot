/** Chat ids are UUIDs made by the client (the browser or the CLI). Checked before they reach Mastra. */
export const isThreadId = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)
