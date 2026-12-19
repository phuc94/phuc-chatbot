/** The console's small drawings: the 60-second rate charts, sparklines and the expert map. */

import type { BasaltState } from '@phuc/shared/basalt'

export const TIER_COLORS = ['var(--tier-vram)', 'var(--tier-peer)', 'var(--tier-cpu)', 'var(--tier-ssd)']
export const TIER_NAMES = ['VRAM', 'Peer card', 'CPU and RAM', 'SSD']

/** The next round number at or above `value`, so the chart's top label reads 50, 250, 1000 and the like. */
function niceCeiling(value: number, floor: number): number {
  const v = Math.max(value, floor)
  const step = 10 ** Math.floor(Math.log10(v))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * step >= v) return m * step
  return 10 * step
}

function points(values: number[], width: number, height: number, top: number): string {
  const n = Math.max(values.length - 1, 1)
  return values.map((v, i) => `${((i / n) * width).toFixed(1)},${(height - (Math.max(0, v) / top) * height).toFixed(1)}`).join(' ')
}

export function RateChart({ values, floor, label }: { values: number[]; floor: number; label: string }) {
  const width = 600
  const height = 200
  const top = niceCeiling(Math.max(0, ...values), floor)
  const line = values.length > 1 ? points(values, width, height, top) : `0,${height} ${width},${height}`
  return (
    <figure className="relative mt-4" aria-label={`${label}, last 60 seconds, up to ${top}`}>
      <span className="absolute -top-1 right-0 font-mono text-xs text-muted">{top}</span>
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="h-40 w-full overflow-visible md:h-56">
        <polygon points={`0,${height} ${line} ${width},${height}`} className="fill-accent/10" />
        <polyline
          points={line}
          className="fill-none stroke-accent"
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
        <line x1={0} x2={width} y1={height} y2={height} className="stroke-line" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </svg>
    </figure>
  )
}

export function Sparkline({ values, max, className = '' }: { values: number[] | undefined; max?: number; className?: string }) {
  const data = values?.filter((v): v is number => typeof v === 'number') ?? []
  const width = 120
  const height = 28
  const top = max ?? Math.max(1e-9, ...data)
  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className={`h-7 w-full ${className}`} aria-hidden="true">
      {data.length > 1 && (
        <polyline
          points={points(data, width, height, top)}
          className="fill-none stroke-accent"
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  )
}

/** A bar split by expert tier, as fractions that add up to about 1. */
export function TierBar({ parts }: { parts: number[] }) {
  return (
    <div className="flex h-2 w-full overflow-hidden rounded-full bg-raised">
      {parts.map((part, tier) =>
        part > 0 ? <div key={tier} style={{ width: `${part * 100}%`, background: TIER_COLORS[tier] }} /> : null,
      )}
    </div>
  )
}

/**
 * The sampled experts as a honeycomb: colour is where each one lives now, brightness how often decode looked it
 * up lately, and an orange edge a lookup served off the GPU in the last second.
 */
export function ExpertMap({ map }: { map: NonNullable<BasaltState['experts_map']> }) {
  const tier = map.tier ?? []
  const recent = map.recent ?? []
  const routed = map.routed ?? []
  const n = tier.length
  if (n === 0) return <div className="grid h-48 place-items-center text-sm text-muted">No expert map for this model.</div>

  const columns = Math.max(8, Math.round(Math.sqrt(n * 2.6)))
  const rows = Math.ceil(n / columns)
  const r = 10
  const w = Math.sqrt(3) * r
  const h = 1.5 * r
  const hottest = Math.max(1e-9, ...recent)
  const hex = Array.from({ length: 6 }, (_, k) => {
    const a = (Math.PI / 3) * k + Math.PI / 6
    return `${(Math.cos(a) * r * 0.9).toFixed(2)},${(Math.sin(a) * r * 0.9).toFixed(2)}`
  }).join(' ')

  return (
    <svg
      viewBox={`${-w / 2 - 1} ${-r - 1} ${columns * w + w / 2 + 2} ${(rows - 1) * h + 2 * r + 2}`}
      className="w-full"
      role="img"
      aria-label={`${n} experts sampled from ${map.total ?? n}`}
    >
      {tier.map((t, i) => {
        const row = Math.floor(i / columns)
        const col = i % columns
        const x = col * w + (row % 2 ? w / 2 : 0)
        const y = row * h
        const heat = Math.min(1, (recent[i] ?? 0) / hottest)
        const ember = (routed[i] ?? 0) > 0 && t !== 0
        return (
          <polygon
            key={i}
            points={hex}
            transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
            fill={TIER_COLORS[t] ?? TIER_COLORS[0]}
            fillOpacity={0.14 + 0.86 * heat}
            stroke={ember ? 'var(--ember)' : 'none'}
            strokeWidth={ember ? 1.5 : 0}
          />
        )
      })}
    </svg>
  )
}
