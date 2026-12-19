/**
 * A real Chrome that the agent drives: open pages, click, type, scroll and read what is on screen.
 * Use it for pages that need JavaScript, a click or a form. Simple reading goes through the faster
 * read-web-page tool.
 *
 * Built on Mastra's AgentBrowser (Playwright). Each chat gets its own browser, opened on first use.
 * It uses Playwright's Chromium if it is installed (`npx playwright install chromium`), otherwise the
 * Chrome or Edge already on this PC, so nothing extra has to be downloaded. See docs/03-configuration.md.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { AgentBrowser } from '@mastra/agent-browser'
import type { Tool } from '@mastra/core/tools'
import { env } from '../config/env.ts'
import { blockedReason } from '../tools/web-safety.ts'

type BrowserContext = NonNullable<ReturnType<Awaited<ReturnType<AgentBrowser['getManagerForThread']>>['getContext']>>

/** Chrome, then Edge, at their usual Windows, macOS and Linux places. */
function installedBrowser(): string | undefined {
  const programFiles = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean) as string[]
  const candidates = [
    ...programFiles.map((dir) => join(dir, 'Google', 'Chrome', 'Application', 'chrome.exe')),
    ...programFiles.map((dir) => join(dir, 'Microsoft', 'Edge', 'Application', 'msedge.exe')),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/microsoft-edge',
  ]
  return candidates.find((path) => existsSync(path))
}

/** Playwright's own Chromium, when `npx playwright install chromium` has been run. */
function playwrightChromiumInstalled(): boolean {
  const dir =
    process.env.PLAYWRIGHT_BROWSERS_PATH ||
    (process.platform === 'win32' ? join(process.env.LOCALAPPDATA ?? '', 'ms-playwright')
    : process.platform === 'darwin' ? join(process.env.HOME ?? '', 'Library', 'Caches', 'ms-playwright')
    : join(process.env.HOME ?? '', '.cache', 'ms-playwright'))
  return existsSync(dir)
}

/** Stops every request (pages, images, scripts, fetch, websockets) to this PC or the local network. */
async function guard(context: BrowserContext) {
  await context.route('**/*', async (route) => {
    if (await blockedReason(route.request().url())) await route.abort('blockedbyclient')
    else await route.continue()
  })
  await context.routeWebSocket(/.*/, async (ws) => {
    const url = ws.url().replace(/^ws/, 'http')
    if (await blockedReason(url)) await ws.close({ code: 1008, reason: 'Blocked' })
    else ws.connectToServer()
  })
}

/** AgentBrowser whose tools first make sure the chat's browser has the {@link guard}. */
class SafeAgentBrowser extends AgentBrowser {
  private guarded = new WeakSet<BrowserContext>()

  override getTools(): Record<string, Tool<any, any>> {
    const tools = super.getTools()
    for (const tool of Object.values(tools)) {
      const execute = tool.execute!.bind(tool)
      tool.execute = async (input: any, ctx: any) => {
        if (tool.id === 'browser_goto') {
          const reason = await blockedReason(input?.url)
          if (reason) return { success: false, code: 'blocked_url', message: reason }
        }
        const threadId = ctx?.agent?.threadId
        this.setCurrentThread(threadId)
        await this.ensureReady()
        const context = (await this.getManagerForThread(threadId)).getContext()
        if (context && !this.guarded.has(context)) {
          await guard(context)
          this.guarded.add(context)
        }
        return execute(input, ctx)
      }
    }
    return tools
  }
}

export const browser = new SafeAgentBrowser({
  headless: env.browserHeadless,
  scope: 'thread',
  executablePath: env.browserExecutablePath ?? (playwrightChromiumInstalled() ? undefined : installedBrowser()),
  // Screenshots need a model that can see images. Remove this line if yours can.
  excludeTools: ['browser_screenshot'],
})
