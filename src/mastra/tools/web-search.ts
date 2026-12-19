/**
 * Searches the web, so the model can answer about things after its training or that it never knew.
 *
 * Works with one of three providers, chosen by which setting is filled in .env (docs/03-configuration.md):
 * Tavily or Brave (an API key, both have free monthly credit) or SearXNG (your own server, no key).
 */
import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { env } from '../config/env.ts'

type Hit = { title: string; url: string; snippet: string; published?: string }
type Search = { provider: string; answer?: string; results: Hit[] }
type Options = { query: string; limit: number; recency?: 'day' | 'week' | 'month' | 'year'; signal: AbortSignal }

const SNIPPET_CHARS = 500
const clip = (text: unknown) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, SNIPPET_CHARS)

async function getJson(url: string, init: RequestInit) {
  const response = await fetch(url, init)
  if (!response.ok) throw new Error(`The search service answered ${response.status} ${response.statusText}: ${clip(await response.text())}`)
  return response.json() as Promise<any>
}

async function tavily({ query, limit, recency, signal }: Options): Promise<Search> {
  const data = await getJson('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.tavilyApiKey}` },
    body: JSON.stringify({ query, max_results: limit, search_depth: 'basic', include_answer: 'basic', ...(recency && { time_range: recency }) }),
    signal,
  })
  return {
    provider: 'tavily',
    answer: data.answer || undefined,
    results: (data.results ?? []).map((r: any) => ({ title: clip(r.title), url: r.url, snippet: clip(r.content), published: r.published_date || undefined })),
  }
}

async function brave({ query, limit, recency, signal }: Options): Promise<Search> {
  const params = new URLSearchParams({ q: query, count: String(limit) })
  if (recency) params.set('freshness', { day: 'pd', week: 'pw', month: 'pm', year: 'py' }[recency])
  const data = await getJson(`https://api.search.brave.com/res/v1/web/search?${params}`, {
    headers: { Accept: 'application/json', 'X-Subscription-Token': env.braveApiKey! },
    signal,
  })
  return {
    provider: 'brave',
    results: (data.web?.results ?? []).map((r: any) => ({ title: clip(r.title), url: r.url, snippet: clip(r.description?.replace(/<[^>]+>/g, '')), published: r.age || undefined })),
  }
}

async function searxng({ query, limit, recency, signal }: Options): Promise<Search> {
  const params = new URLSearchParams({ q: query, format: 'json' })
  if (recency) params.set('time_range', recency)
  const data = await getJson(`${env.searxngUrl!.replace(/\/+$/, '')}/search?${params}`, { headers: { Accept: 'application/json' }, signal })
  return {
    provider: 'searxng',
    answer: data.answers?.[0] ? clip(typeof data.answers[0] === 'string' ? data.answers[0] : data.answers[0].answer) : undefined,
    results: (data.results ?? []).slice(0, limit).map((r: any) => ({ title: clip(r.title), url: r.url, snippet: clip(r.content), published: r.publishedDate || undefined })),
  }
}

/** The first provider with a setting, or undefined when none is set up. */
const provider = env.tavilyApiKey ? tavily : env.braveApiKey ? brave : env.searxngUrl ? searxng : undefined

export const webSearchAvailable = provider !== undefined

export const webSearchTool = createTool({
  id: 'web-search',
  description:
    'Search the web. Returns titles, addresses and short extracts. Use it for current events, recent facts, prices, ' +
    'documentation and anything you are not sure about. Then read the most useful pages with the read-web-page tool before answering, and cite the addresses you used.',
  inputSchema: z.object({
    query: z.string().min(2).max(300).describe('Search keywords, like you would type into a search engine'),
    limit: z.number().int().min(1).max(10).default(5).describe('How many results, default 5'),
    recency: z.enum(['day', 'week', 'month', 'year']).optional().describe('Only results from the last day, week, month or year'),
  }),
  outputSchema: z.object({
    provider: z.string().optional(),
    answer: z.string().optional(),
    results: z.array(z.object({ title: z.string(), url: z.string(), snippet: z.string(), published: z.string().optional() })),
    error: z.string().optional(),
  }),
  execute: async ({ query, limit, recency }, ctx) => {
    if (!provider) return { results: [], error: 'Web search is not set up. Set TAVILY_API_KEY, BRAVE_API_KEY or SEARXNG_URL in .env.' }
    try {
      const signal = AbortSignal.any([AbortSignal.timeout(15_000), ...(ctx?.abortSignal ? [ctx.abortSignal] : [])])
      return await provider({ query, limit, recency, signal })
    } catch (error) {
      return { results: [], error: error instanceof Error ? error.message : String(error) }
    }
  },
})
