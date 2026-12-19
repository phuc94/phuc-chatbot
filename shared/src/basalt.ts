/**
 * The parts of Basalt's console snapshot (GET /api/state/stream, the same shape as its /metrics with slots) that
 * the web console and the CLI read. Every field is optional: a starting or empty server sends far less.
 */
export type ExpertHit = { vram?: number; peer?: number; cpu?: number; lookups_s?: number; peer_s?: number; ram_s?: number }

export type BasaltRequest = {
  id: string
  path?: string | null
  slot?: number | null
  model?: string | null
  time: number
  duration_s?: number | null
  finish?: string | null
  prompt_tokens?: number | null
  reused?: number | null
  output_tokens?: number | null
  prompt_ms?: number | null
  decode_tok_s?: number | null
  hit_rate?: number | null
  pcie_share?: number | null
  ssd_share?: number | null
  drafts_offered?: number | null
  drafts_accepted?: number | null
  ttft_s?: number | null
}

export type BasaltSlot = {
  id: number
  n_ctx?: number
  is_processing?: boolean
  state?: string
  api?: string | null
  model?: string | null
  tok_s?: number
  generated?: number
  max_tokens?: number | null
  prompt_tokens?: number
  prefill_done?: number
  reused?: number | null
  ttft_s?: number | null
  ctx_used?: number
  drafts_offered?: number
  drafts_accepted?: number
  path?: string | null
  prompt_ms?: number | null
  hit?: ExpertHit | null
}

export type BasaltGpu = {
  index: number
  util?: number
  mem_used?: number
  mem_total?: number
  mem_used_peak?: number
  temp?: number
  power?: number
  power_limit?: number
  pcie_gen?: number
  pcie_gen_max?: number
  pcie_width?: number
  pcie_rx_mb?: number
  pcie_tx_mb?: number
  sm_clock?: number
  mem_clock?: number
  throttle?: string
  expert_slots?: number
  vram_parts?: { experts?: number; kv?: number; other?: number }
}

export type GpuHistory = {
  index: number
  util?: number[]
  power?: number[]
  temp?: number[]
  mem_used?: number[]
  pcie_rx_mb?: number[]
  pcie_tx_mb?: number[]
}

export type BasaltState = {
  engine?: {
    model?: string
    max_context?: number
    version?: string
    quant?: string
    kv?: string
    commit?: string
    expert_slots?: number
    expert_total?: number | null
  }
  live?: {
    state?: string
    phase?: string | null
    tok_s?: number | null
    prompt_tokens?: number | null
    generated?: number | null
    elapsed_s?: number | null
    prefill_tok_s_mean?: number | null
    load?: { percent?: number; kind?: string } | null
    slots?: { total?: number; active?: number; queue_depth?: number }
    queue?: { api?: string | null; model?: string | null; prompt_tokens?: number | null; waited_s?: number }[]
    kv?: { used_tokens?: number; capacity_tokens?: number }
  }
  requests?: BasaltRequest[]
  slots?: BasaltSlot[]
  best?: {
    decode?: { tok_s: number; id: string; time: number; output_tokens?: number }
    prefill?: { tok_s: number; id: string; time: number; read_tokens?: number }
  }
  experts_map?: { kind?: string; total?: number; tier?: number[]; routed?: number[]; recent?: number[] } | null
  started?: number
  totals?: {
    since?: number
    requests?: number
    prompt?: number
    reused?: number
    written?: number
    prompt_ms?: number
    decode_ms?: number
    cost_usd?: number
  }
  conversation?: { parked?: number; bytes?: number; evictions?: number; refused?: number; restored?: number; restored_ms?: number }
  hardware?: {
    gpus?: BasaltGpu[]
    cpu?: number
    ram_used?: number
    ram_total?: number
    disk_read_mb?: number
    disk_hist?: number[]
  }
  hardware_static?: {
    gpus?: { index: number; name?: string; bus?: string }[]
    cpu_name?: string
    cores?: number
    threads?: number
    driver?: string
    cuda?: string
  }
  history?: {
    tok_s?: number[]
    prefill_tok_s_mean?: number[]
    gpus?: GpuHistory[]
  }
  models?: { id: string; status?: { value?: string }; asleep?: boolean }[]
}

export type LogLine = { id: number; t: number; src?: string; lvl?: string; msg: string }

/** A prompt read under this many new tokens has no meaningful read rate (Basalt's own rule). */
export const MIN_READ_TOKENS = 512

export function readTokens(r: BasaltRequest): number {
  return Math.max(0, (r.prompt_tokens ?? 0) - (r.reused ?? 0))
}

export function prefillRate(r: BasaltRequest): number | null {
  const read = readTokens(r)
  return read >= MIN_READ_TOKENS && r.prompt_ms ? read / (r.prompt_ms / 1000) : null
}

export const dash = '–'

export function num(value: number | null | undefined, digits = 1): string {
  return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : dash
}

export function int(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value).toLocaleString('en-US') : dash
}

export function compact(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return dash
  const abs = Math.abs(value)
  if (abs >= 1e9) return `${(value / 1e9).toFixed(1)}B`
  if (abs >= 1e6) return `${(value / 1e6).toFixed(abs >= 1e7 ? 0 : 1)}M`
  if (abs >= 1e3) return `${(value / 1e3).toFixed(abs >= 1e5 ? 0 : 1)}k`
  return String(Math.round(value))
}

export function pct(value: number | null | undefined, digits = 1): string {
  return typeof value === 'number' && Number.isFinite(value) ? `${(value * 100).toFixed(digits)}%` : dash
}

export function gib(bytes: number | null | undefined): string {
  return typeof bytes === 'number' ? `${(bytes / 2 ** 30).toFixed(1)} GiB` : dash
}

export function clock(epochSeconds: number): string {
  return new Date(epochSeconds * 1000).toLocaleTimeString('en-GB', { hour12: false })
}

export function duration(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return dash
  if (seconds < 60) return `${seconds.toFixed(seconds < 10 ? 1 : 0)} s`
  const m = Math.floor(seconds / 60)
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  return h < 48 ? `${h} h ${m % 60} min` : `${Math.floor(h / 24)} days`
}

export function endpoint(path: string | null | undefined): string {
  if (!path) return dash
  if (path.includes('chat/completions')) return 'chat'
  if (path.endsWith('/messages')) return 'messages'
  if (path.endsWith('/responses')) return 'responses'
  if (path.endsWith('/completions')) return 'completions'
  return path.replace(/^\/(v1\/)?/, '')
}

/**
 * The figures at the top of the console: what the engine is doing, and its decode and prompt-reading rates.
 * Each rate is the live one while it runs, otherwise the one from the last request.
 */
export function headline(state: BasaltState) {
  const live = state.live ?? {}
  const requests = state.requests ?? []
  const last = requests[0]
  const decodingNow = typeof live.tok_s === 'number'
  const decode = decodingNow ? live.tok_s : last?.decode_tok_s
  const status = live.load?.percent != null ? `loading ${Math.round(live.load.percent)}%` : (live.phase ?? live.state ?? 'idle')
  const readingNow = live.state === 'prompt' && typeof live.prefill_tok_s_mean === 'number'
  const lastRead = requests.map(prefillRate).find((rate) => rate !== null) ?? null
  const prefill = readingNow ? live.prefill_tok_s_mean : lastRead
  return { status, decodingNow, decode, readingNow, prefill }
}
