'use client'

import { useState } from 'react'
import { Sparkline, TierBar } from './charts'
import {
  type BasaltState,
  type LogLine,
  clock,
  compact,
  dash,
  duration,
  endpoint,
  gib,
  int,
  num,
  pct,
  prefillRate,
} from '@phuc/shared/basalt'

export function Label({ children, extra }: { children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <h2 className="mb-2 flex items-baseline gap-3 font-mono text-xs tracking-[0.12em] text-ink uppercase">
      {children}
      {extra && <span className="font-sans text-xs tracking-normal text-muted normal-case">{extra}</span>}
    </h2>
  )
}

function Rows({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
      {rows.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="text-muted">{name}</dt>
          <dd className="text-right font-mono tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Card({ title, extra, children }: { title: string; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-panel p-4">
      <Label extra={extra}>{title}</Label>
      {children}
    </section>
  )
}

export function RequestsPane({ state }: { state: BasaltState }) {
  const queue = state.live?.queue ?? []
  const requests = state.requests ?? []
  const severalSlots = (state.live?.slots?.total ?? 1) > 1
  const head = ['Time', 'ID', ...(severalSlots ? ['Slot'] : []), 'Endpoint', 'Duration', 'Prompt', 'Cache', 'Prefill', 'TTFT', 'Output', 'Rate', 'Draft', 'Experts']
  return (
    <div className="space-y-8">
      <section>
        <Label>Queue</Label>
        {queue.length === 0 ? (
          <p className="text-sm text-muted">Queue empty · no request is waiting</p>
        ) : (
          <ul className="space-y-1 font-mono text-sm">
            {queue.map((item, i) => (
              <li key={i} className="flex gap-6">
                <span>{endpoint(item.api)}</span>
                <span className="text-muted">{int(item.prompt_tokens)} tok</span>
                <span className="text-muted">waiting {duration(item.waited_s)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <Label>Recent requests</Label>
        {requests.length === 0 ? (
          <p className="text-sm text-muted">No requests since Basalt started.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[56rem] text-sm">
              <thead>
                <tr className="border-b border-line text-muted">
                  {head.map((name, i) => (
                    <th key={name} className={`py-2 font-normal ${i < (severalSlots ? 4 : 3) ? 'text-left' : 'text-right'}`}>
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums">
                {requests.map((r) => {
                  const cache = r.prompt_tokens ? (r.reused ?? 0) / r.prompt_tokens : null
                  const draft = r.drafts_offered ? (r.drafts_accepted ?? 0) / r.drafts_offered : null
                  return (
                    <tr key={r.id} className="border-b border-line/60">
                      <td className="py-2">{clock(r.time)}</td>
                      <td>{r.id}</td>
                      {severalSlots && <td>{r.slot ?? dash}</td>}
                      <td>{endpoint(r.path)}</td>
                      <td className="text-right">{duration(r.duration_s)}</td>
                      <td className="text-right">{compact(r.prompt_tokens)}</td>
                      <td className="text-right">{pct(cache, 0)}</td>
                      <td className="text-right">{num(prefillRate(r), 0)}</td>
                      <td className="text-right">{r.ttft_s == null ? dash : `${num(r.ttft_s)} s`}</td>
                      <td className="text-right">{compact(r.output_tokens)}</td>
                      <td className="text-right">{num(r.decode_tok_s)}</td>
                      <td className="text-right">{pct(draft, 0)}</td>
                      <td className="text-right">{pct(r.hit_rate)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export function StatsPane({ state }: { state: BasaltState }) {
  const t = state.totals ?? {}
  const last = state.requests?.[0]
  const best = state.best ?? {}
  const conv = state.conversation ?? {}
  const requests = t.requests ?? 0
  const decodeRate = t.decode_ms ? (t.written ?? 0) / (t.decode_ms / 1000) : null
  const readRate = t.prompt_ms ? ((t.prompt ?? 0) - (t.reused ?? 0)) / (t.prompt_ms / 1000) : null
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <Card title="Per request" extra="average">
        <Rows
          rows={[
            ['Prompt', requests ? compact((t.prompt ?? 0) / requests) : dash],
            ['From cache', t.prompt ? pct((t.reused ?? 0) / t.prompt, 0) : dash],
            ['Output', requests ? compact((t.written ?? 0) / requests) : dash],
            ['Decode', decodeRate ? `${num(decodeRate)} tok/s` : dash],
            ['Prefill', readRate ? `${num(readRate, 0)} tok/s` : dash],
          ]}
        />
      </Card>
      <Card title="Last request" extra={last?.id}>
        <Rows
          rows={[
            ['Prompt', last ? `${int(last.prompt_tokens)} tok` : dash],
            ['Output', last ? `${int(last.output_tokens)} tok` : dash],
            ['Decode', last ? `${num(last.decode_tok_s)} tok/s` : dash],
            ['Time to first token', last?.ttft_s != null ? `${num(last.ttft_s, 2)} s` : dash],
            ['Finish', last?.finish ?? dash],
          ]}
        />
      </Card>
      <Card title="Best" extra="since start">
        <Rows
          rows={[
            ['Decode', best.decode ? `${num(best.decode.tok_s)} tok/s` : dash],
            ['Decode request', best.decode ? `${best.decode.id} · ${clock(best.decode.time)}` : dash],
            ['Prefill', best.prefill ? `${num(best.prefill.tok_s, 0)} tok/s` : dash],
            ['Prefill request', best.prefill ? `${best.prefill.id} · ${clock(best.prefill.time)}` : dash],
          ]}
        />
      </Card>
      <Card title="Totals" extra={t.since ? `since ${new Date(t.since * 1000).toLocaleString()}` : undefined}>
        <Rows
          rows={[
            ['Requests', int(t.requests)],
            ['Prompt tokens', compact(t.prompt)],
            ['Reused from cache', compact(t.reused)],
            ['Output tokens', compact(t.written)],
            ['Reading prompts', duration((t.prompt_ms ?? 0) / 1000)],
            ['Writing output', duration((t.decode_ms ?? 0) / 1000)],
          ]}
        />
      </Card>
      {Object.keys(conv).length > 0 && (
        <Card title="Conversation cache">
          <Rows
            rows={[
              ['Parked', int(conv.parked)],
              ['Size', gib(conv.bytes)],
              ['Restored', int(conv.restored)],
              ['Restore time', conv.restored_ms != null ? `${int(conv.restored_ms)} ms` : dash],
              ['Evictions', int(conv.evictions)],
              ['Refused', int(conv.refused)],
            ]}
          />
        </Card>
      )}
    </div>
  )
}

export function SlotsPane({ state }: { state: BasaltState }) {
  const slots = state.slots ?? []
  if (slots.length === 0) return <p className="text-sm text-muted">No slots. Is a model loaded?</p>
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {slots.map((s) => {
        const hit = s.hit
        const draft = s.drafts_offered ? (s.drafts_accepted ?? 0) / s.drafts_offered : null
        return (
          <Card key={s.id} title={`Slot ${s.id}`} extra={s.state ?? (s.is_processing ? 'busy' : 'idle')}>
            <Rows
              rows={[
                ['Endpoint', endpoint(s.path ?? s.api)],
                ['Rate', s.is_processing ? `${num(s.tok_s)} tok/s` : dash],
                ['Prompt', `${int(s.prompt_tokens)} tok`],
                ['Generated', `${int(s.generated)} tok`],
                ['Context', `${compact(s.ctx_used)} / ${compact(s.n_ctx)}`],
                ['Drafts accepted', pct(draft, 0)],
              ]}
            />
            {s.n_ctx ? (
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-raised">
                <div className="h-full bg-accent" style={{ width: `${Math.min(100, ((s.ctx_used ?? 0) / s.n_ctx) * 100)}%` }} />
              </div>
            ) : null}
            {hit && (
              <div className="mt-4 space-y-2">
                <TierBar parts={[hit.vram ?? 0, hit.peer ?? 0, hit.cpu ?? 0]} />
                <p className="text-xs text-muted">
                  Experts: {pct(hit.vram)} VRAM · {pct(hit.peer ?? 0)} over PCIe · {pct(hit.cpu)} CPU
                </p>
              </div>
            )}
          </Card>
        )
      })}
    </div>
  )
}

export function HardwarePane({ state }: { state: BasaltState }) {
  const hw = state.hardware ?? {}
  const info = state.hardware_static ?? {}
  const history = state.history?.gpus ?? []
  const engine = state.engine ?? {}
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {(hw.gpus ?? []).map((g) => {
        const name = info.gpus?.find((x) => x.index === g.index)?.name ?? `GPU ${g.index}`
        const h = history.find((x) => x.index === g.index)
        const parts = g.vram_parts
        return (
          <Card key={g.index} title={`GPU ${g.index}`} extra={name}>
            <div className="space-y-3">
              <Metric label="Load" value={`${int(g.util)}%`} values={h?.util} max={100} />
              <Metric
                label="Power"
                value={`${num(g.power, 0)} W${g.power_limit ? ` / ${int(g.power_limit)} W` : ''}`}
                values={h?.power}
                max={g.power_limit}
              />
              <Metric label="Temperature" value={`${int(g.temp)} °C`} values={h?.temp} max={100} />
              <Metric
                label="VRAM"
                value={`${gib(g.mem_used)} / ${gib(g.mem_total)}`}
                values={h?.mem_used}
                max={g.mem_total}
              />
              {parts && (
                <p className="text-xs text-muted">
                  experts {gib(parts.experts)} · KV {gib(parts.kv)} · other {gib(parts.other)}
                </p>
              )}
              <Metric
                label="PCIe"
                value={`↓ ${num(g.pcie_rx_mb)} ↑ ${num(g.pcie_tx_mb)} MB/s`}
                values={h?.pcie_rx_mb}
              />
              <Rows
                rows={[
                  ['Link', g.pcie_gen ? `Gen ${g.pcie_gen}/${g.pcie_gen_max ?? '?'} x${g.pcie_width ?? '?'}` : dash],
                  ['Clocks', g.sm_clock ? `${int(g.sm_clock)} / ${int(g.mem_clock)} MHz` : dash],
                  ['Throttle', g.throttle || 'none'],
                ]}
              />
            </div>
          </Card>
        )
      })}
      <Card title="System" extra={info.cpu_name}>
        <div className="space-y-3">
          <Metric label="CPU" value={`${num(hw.cpu)}%`} />
          <Metric
            label="RAM"
            value={`${gib(hw.ram_used)} / ${gib(hw.ram_total)}`}
          />
          <Metric label="Disk reads" value={`${num(hw.disk_read_mb)} MB/s`} values={hw.disk_hist} />
          <Rows
            rows={[
              ['Cores', info.cores ? `${info.cores} cores · ${info.threads ?? '?'} threads` : dash],
              [
                'Experts in VRAM',
                engine.expert_slots && engine.expert_total
                  ? `${int(engine.expert_slots)} / ${int(engine.expert_total)} (${pct(engine.expert_slots / engine.expert_total, 0)})`
                  : dash,
              ],
              ['Driver', info.driver ? `${info.driver}${info.cuda ? ` · CUDA ${info.cuda}` : ''}` : dash],
              ['Basalt', engine.version ? `${engine.version}${engine.commit ? ` (${engine.commit})` : ''}` : dash],
              ['Running since', state.started ? new Date(state.started * 1000).toLocaleString() : dash],
            ]}
          />
        </div>
      </Card>
    </div>
  )
}

function Metric({ label, value, values, max }: { label: string; value: string; values?: number[]; max?: number }) {
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span className="text-muted">{label}</span>
        <span className="font-mono tabular-nums">{value}</span>
      </div>
      {values && <Sparkline values={values} max={max} />}
    </div>
  )
}

export function LogsPane({ lines }: { lines: LogLine[] }) {
  const [warningsOnly, setWarningsOnly] = useState(false)
  const shown = warningsOnly ? lines.filter((l) => l.lvl === 'warn' || l.lvl === 'warning' || l.lvl === 'error') : lines
  return (
    <div>
      <div className="mb-3 flex gap-2 text-sm">
        {[false, true].map((only) => (
          <button
            key={String(only)}
            type="button"
            onClick={() => setWarningsOnly(only)}
            aria-pressed={warningsOnly === only}
            className={`rounded-lg border px-3 py-1 ${warningsOnly === only ? 'border-accent text-accent' : 'border-line text-muted hover:text-ink'}`}
          >
            {only ? 'Warnings' : 'All'}
          </button>
        ))}
      </div>
      <ol className="max-h-[32rem] overflow-y-auto rounded-xl border border-line bg-panel p-3 font-mono text-xs leading-relaxed">
        {shown.length === 0 && <li className="text-muted">No lines yet.</li>}
        {shown
          .slice()
          .reverse()
          .map((line) => (
            <li key={line.id} className={`flex gap-3 ${line.lvl === 'error' ? 'text-danger' : line.lvl?.startsWith('warn') ? 'text-[var(--tier-ssd)]' : ''}`}>
              <span className="shrink-0 text-muted">{clock(line.t)}</span>
              <span className="w-12 shrink-0 text-muted">{line.src === 'eng' ? 'engine' : (line.src ?? '')}</span>
              <span className="break-all whitespace-pre-wrap">{line.msg}</span>
            </li>
          ))}
      </ol>
    </div>
  )
}
