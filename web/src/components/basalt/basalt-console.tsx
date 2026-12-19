'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ExpertMap, RateChart, TIER_COLORS, TIER_NAMES } from './charts'
import { HardwarePane, Label, LogsPane, RequestsPane, SlotsPane, StatsPane } from './panes'
import { type BasaltState, compact, dash, headline, num, pct } from '@phuc/shared/basalt'
import { useBasaltLogs, useBasaltState } from './use-basalt'

const TABS = ['requests', 'stats', 'slots', 'hardware', 'logs'] as const
type Tab = (typeof TABS)[number]

/** Basalt's console page, rebuilt inside the chat app from the data Basalt streams to its own page. */
export function BasaltConsole() {
  const { state, connection } = useBasaltState()
  const logs = useBasaltLogs()
  const [tab, setTab] = useState<Tab>('requests')

  const model = state?.engine?.model ?? state?.models?.[0]?.id
  const totals = state?.totals
  const newest = logs.at(-1)

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center gap-4 border-b border-line px-4 py-3 md:px-10">
        <Link href="/" className="rounded-lg px-2 py-1 text-sm text-muted hover:bg-raised hover:text-ink">
          ← Chat
        </Link>
        <h1 className="text-xl font-semibold tracking-tight">Basalt</h1>
        {model && <span className="rounded-lg border border-line px-3 py-1 text-sm font-medium">{model}</span>}
        <span className="ml-auto flex items-center gap-2 text-sm text-muted">
          <span
            className={`size-2 rounded-full ${connection === 'live' ? 'bg-accent' : connection === 'offline' ? 'bg-danger' : 'bg-muted'}`}
            aria-hidden="true"
          />
          {connection === 'live' ? 'Live' : connection === 'offline' ? 'Offline' : 'Connecting'}
        </span>
      </header>

      <main className="flex-1 px-4 py-6 md:px-10">
        {connection === 'offline' && (
          <p role="status" className="mb-6 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
            Basalt is not responding. Start it on the PC, and this page reconnects by itself.
          </p>
        )}
        {!state ? (
          <p className="text-sm text-muted">{connection === 'offline' ? '' : 'Connecting to Basalt…'}</p>
        ) : (
          <>
            <Hero state={state} />
            <Tabs state={state} logs={logs.length} tab={tab} onTab={setTab} />
            <div className="pt-6 pb-10">
              {tab === 'requests' && <RequestsPane state={state} />}
              {tab === 'stats' && <StatsPane state={state} />}
              {tab === 'slots' && <SlotsPane state={state} />}
              {tab === 'hardware' && <HardwarePane state={state} />}
              {tab === 'logs' && <LogsPane lines={logs} />}
            </div>
          </>
        )}
      </main>

      <footer className="sticky bottom-0 flex items-center gap-4 border-t border-line bg-page px-4 py-2 font-mono text-xs text-muted md:px-10">
        <span className="min-w-0 flex-1 truncate" title={newest?.msg}>
          {newest ? `${new Date(newest.t * 1000).toLocaleTimeString('en-GB')}  ${newest.src === 'eng' ? 'engine' : (newest.src ?? '')}  ${newest.msg}` : ''}
        </span>
        {totals && (
          <span className="shrink-0">
            {compact(totals.requests)} requests · {compact(totals.prompt)} prompt · {compact(totals.written)} output
          </span>
        )}
      </footer>
    </div>
  )
}

function Hero({ state }: { state: BasaltState }) {
  const live = state.live ?? {}
  const requests = state.requests ?? []
  const last = requests[0]
  const slots = live.slots?.total ?? state.slots?.length ?? 0

  const { status, decodingNow, decode, readingNow, prefill } = headline(state)
  const lastCached = last?.prompt_tokens ? (last.reused ?? 0) / last.prompt_tokens : 0

  // where the experts came from: the running request's slot while one decodes, else the last request
  const busySlot = state.slots?.find((s) => s.is_processing && s.hit)
  const hit = busySlot?.hit
  const vram = hit ? (hit.vram ?? 0) : (last?.hit_rate ?? null)
  const peer = hit ? (hit.peer ?? 0) : (last?.pcie_share ?? 0)
  const ssd = hit ? 0 : (last?.ssd_share ?? 0)
  const cpu = vram === null ? null : Math.max(0, 1 - vram - peer - ssd)
  const map = state.experts_map

  return (
    <section className="grid gap-10 lg:grid-cols-3">
      <div>
        <Label extra={decodingNow ? 'live' : 'last request'}>Decode</Label>
        <Figure value={num(decode)} unit="tok/s" />
        <p className="text-sm text-muted">
          {slots} slot{slots === 1 ? '' : 's'} · {status}
        </p>
        <RateChart values={state.history?.tok_s ?? []} floor={50} label="Decode rate" />
      </div>

      <div>
        <Label extra={readingNow ? 'live' : undefined}>Prefill</Label>
        <Figure value={prefill == null ? dash : num(prefill, 0)} unit={prefill == null ? '' : 'tok/s'} />
        <p className="text-sm text-muted">
          {last?.prompt_tokens != null
            ? `last prompt ${compact(last.prompt_tokens)} tok in ${num((last.prompt_ms ?? 0) / 1000, 2)} s · ${pct(lastCached, 0)} cached`
            : 'no prompt read yet'}
        </p>
        <RateChart values={state.history?.prefill_tok_s_mean ?? []} floor={50} label="Prefill rate" />
      </div>

      <div>
        <Label extra={hit ? 'live' : 'last request'}>Experts</Label>
        <Figure value={pct(vram)} unit="VRAM" dot={TIER_COLORS[0]} />
        <p className="flex flex-wrap gap-x-5 text-sm text-muted">
          <Legend tier={1} value={pct(peer)} name="Over PCIe" />
          <Legend tier={2} value={pct(cpu)} name="CPU" />
          {ssd > 0 && <Legend tier={3} value={pct(ssd)} name={TIER_NAMES[3]} />}
        </p>
        <div className="mt-6">{map ? <ExpertMap map={map} /> : <p className="text-sm text-muted">No expert data.</p>}</div>
        {map?.tier?.length ? (
          <p className="mt-3 text-sm text-muted">
            {map.tier.length} of {compact(map.total)} experts sampled · brightness: looked up lately · orange edge: served off the GPU
          </p>
        ) : null}
      </div>
    </section>
  )
}

function Figure({ value, unit, dot }: { value: string; unit: string; dot?: string }) {
  return (
    <p className="flex items-baseline gap-3 py-1">
      <span className="text-6xl font-medium tracking-tight tabular-nums md:text-7xl">{value}</span>
      {dot && <span className="inline-block size-3 rounded-full" style={{ background: dot }} aria-hidden="true" />}
      {unit && <span className="font-mono text-lg text-muted">{unit}</span>}
    </p>
  )
}

function Legend({ tier, value, name }: { tier: number; value: string; name: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="inline-block size-2.5 rounded-full" style={{ background: TIER_COLORS[tier] }} aria-hidden="true" />
      {name} <span className="font-mono text-ink">{value}</span>
    </span>
  )
}

function Tabs({ state, logs, tab, onTab }: { state: BasaltState; logs: number; tab: Tab; onTab: (tab: Tab) => void }) {
  const slots = state.slots?.length ?? 0
  const gpus = state.hardware?.gpus?.length ?? 0
  const counts: Record<Tab, string> = {
    requests: String(state.requests?.length ?? 0),
    stats: '',
    slots: `${slots} slot${slots === 1 ? '' : 's'}`,
    hardware: `${gpus} GPU${gpus === 1 ? '' : 's'}`,
    logs: String(logs),
  }
  return (
    <div role="tablist" aria-label="Basalt details" className="mt-10 flex gap-6 overflow-x-auto border-b border-line">
      {TABS.map((name) => (
        <button
          key={name}
          type="button"
          role="tab"
          aria-selected={tab === name}
          onClick={() => onTab(name)}
          className={`-mb-px flex shrink-0 items-baseline gap-2 border-b-2 pb-2.5 text-base capitalize ${
            tab === name ? 'border-accent font-medium text-ink' : 'border-transparent text-muted hover:text-ink'
          }`}
        >
          {name}
          {counts[name] && <span className="font-mono text-xs text-muted">{counts[name]}</span>}
        </button>
      ))}
    </div>
  )
}
