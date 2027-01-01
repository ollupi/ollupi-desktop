import { Check, ChevronDown, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { cn } from './cn'

export interface CardAction {
  id: string
  label: string
  variant?: 'primary' | 'secondary' | 'ghost'
  onClick?: () => void
}

export interface CardDetails {
  summary: string
  content: string
}

export interface DinnerSplitPayload {
  kind: 'dinner_split'
  perPerson: string
  subtitle: string
  people: number
  hasTip: boolean
}

export interface RouteGlobePayload {
  kind: 'route_globe'
  distance: string
  subtitle: string
}

export interface SwatchPayload {
  kind: 'swatch'
  hex: string
  bgHex: string
  sunHex: string
}

export interface MetricPayload {
  value: string
  unit?: string
  label: string
  visual?: DinnerSplitPayload | RouteGlobePayload | SwatchPayload
}

export interface StatusDigestPayload {
  status: 'ok' | 'attention' | 'error'
  headline: string
  timestamp?: string
  highlights: Array<{
    label: string
    detail: string
    tone?: 'default' | 'success' | 'warning' | 'danger'
  }>
}

export interface ComparisonPayload {
  items: Array<{
    id: string
    name: string
    badge?: string
    recommended?: boolean
  }>
  dimensions: Array<{
    label: string
    values: Record<string, string | boolean>
  }>
  verdict?: string
}

export interface TimelinePayload {
  layout?: 'vertical' | 'horizontal'
  steps: Array<{
    timeOrStep: string
    title: string
    note?: string
    state?: 'done' | 'current' | 'upcoming'
  }>
}

export interface ChartPayload {
  kind: 'bar' | 'line'
  headline: string
  subtitle?: string
  points: Array<{
    label: string
    value: number
    highlight?: boolean
  }>
}

export interface WorldClockPayload {
  primaryTime: string
  primaryCity: string
  subtitle?: string
  hourAngle?: number
  minuteAngle?: number
  others?: Array<{
    city: string
    time: string
    diff?: string
  }>
}

export interface EntityGridPayload {
  headline?: string
  items: Array<{
    title: string
    subtitle?: string
    meta?: string
    tag?: string
  }>
}

export type CardSchema =
  | { id: string; type: 'metric'; title?: string; payload: MetricPayload; actions?: CardAction[]; details?: CardDetails }
  | { id: string; type: 'status_digest'; title?: string; payload: StatusDigestPayload; actions?: CardAction[]; details?: CardDetails }
  | { id: string; type: 'comparison'; title?: string; payload: ComparisonPayload; actions?: CardAction[]; details?: CardDetails }
  | { id: string; type: 'timeline'; title?: string; payload: TimelinePayload; actions?: CardAction[]; details?: CardDetails }
  | { id: string; type: 'chart'; title?: string; payload: ChartPayload; actions?: CardAction[]; details?: CardDetails }
  | { id: string; type: 'world_clock'; title?: string; payload: WorldClockPayload; actions?: CardAction[]; details?: CardDetails }
  | { id: string; type: 'entity_grid'; title?: string; payload: EntityGridPayload; actions?: CardAction[]; details?: CardDetails }

/** Stippled circle helper for the video's signature point-cloud aesthetic */
function StippledCircle({
  cx,
  cy,
  r,
  color,
  ringColor,
}: {
  cx: number
  cy: number
  r: number
  color: string
  ringColor?: string
}) {
  const dots: Array<{ x: number; y: number; size: number }> = []
  const rings = 5
  for (let ring = 1; ring <= rings; ring++) {
    const rr = (r * ring) / rings
    const count = ring * 8
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + ring * 0.25
      dots.push({
        x: cx + Math.cos(angle) * rr,
        y: cy + Math.sin(angle) * rr,
        size: 1.35,
      })
    }
  }
  dots.push({ x: cx, y: cy, size: 1.5 })

  const outerDots: Array<{ x: number; y: number }> = []
  if (ringColor) {
    const outerCount = 34
    for (let i = 0; i < outerCount; i++) {
      const angle = (i / outerCount) * Math.PI * 2
      outerDots.push({
        x: cx + Math.cos(angle) * (r + 7),
        y: cy + Math.sin(angle) * (r + 7),
      })
    }
  }

  return (
    <g>
      {dots.map((d, idx) => (
        <circle key={idx} cx={d.x} cy={d.y} r={d.size} fill={color} opacity={0.85} />
      ))}
      {outerDots.map((d, idx) => (
        <circle key={`o-${idx}`} cx={d.x} cy={d.y} r={1.6} fill={ringColor} />
      ))}
    </g>
  )
}

function DinnerSplitVisual({ people, hasTip }: { people: number; hasTip: boolean }) {
  const count = Math.min(Math.max(people, 1), 6)
  const cols = count <= 2 ? count : count <= 4 ? 2 : 3
  const rows = Math.ceil(count / cols)
  const width = 260
  const height = rows === 1 ? 100 : 168
  const spacingX = cols === 1 ? 0 : cols === 2 ? 84 : 76
  const spacingY = 76
  const startX = width / 2 - ((cols - 1) * spacingX) / 2
  const startY = height / 2 - ((rows - 1) * spacingY) / 2

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="mx-auto w-full max-w-[260px] overflow-visible">
      {Array.from({ length: count }, (_, i) => {
        const col = i % cols
        const row = Math.floor(i / cols)
        return (
          <StippledCircle
            key={i}
            cx={startX + col * spacingX}
            cy={startY + row * spacingY}
            r={28}
            color="#38A878"
            ringColor={hasTip ? '#FF6B35' : undefined}
          />
        )
      })}
    </svg>
  )
}

function RouteGlobeVisual() {
  const dots: Array<{ x: number; y: number; o: number }> = []
  const cx = 130
  const cy = 88
  const R = 74
  for (let lat = -75; lat <= 75; lat += 9) {
    const phi = (lat * Math.PI) / 180
    const rowR = Math.cos(phi) * R
    const y = cy - Math.sin(phi) * R
    const steps = Math.max(6, Math.round((rowR / R) * 28))
    for (let i = 0; i <= steps; i++) {
      const theta = ((i / steps) - 0.5) * Math.PI
      const x = cx + Math.sin(theta) * rowR
      const depth = Math.cos(theta) * Math.cos(phi)
      const wave = Math.sin(lat * 0.14 + i * 0.55) + Math.cos(lat * 0.22 - i * 0.35)
      if (wave > -0.35) {
        dots.push({ x, y, o: 0.28 + depth * 0.65 })
      }
    }
  }

  return (
    <svg viewBox="0 0 260 176" className="mx-auto w-full max-w-[260px]">
      <circle cx={cx} cy={cy} r={R} fill="#60A5FA" opacity={0.14} />
      {dots.map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r={1.45} fill="#4F7DF3" opacity={d.o} />
      ))}
      <path
        d="M 88 72 Q 132 34 182 78"
        fill="none"
        stroke="#EF4444"
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      <circle cx={88} cy={72} r={4} fill="#EF4444" />
      <circle cx={182} cy={78} r={4} fill="#EF4444" />
      <circle cx={88} cy={72} r={8} fill="#EF4444" opacity={0.22} />
      <circle cx={182} cy={78} r={8} fill="#EF4444" opacity={0.22} />
    </svg>
  )
}

function SunsetVisual({ sunHex }: { sunHex: string }) {
  const sunDots: Array<{ x: number; y: number; r: number }> = []
  const cx = 130
  const cy = 88
  const R = 52
  for (let y = -R; y <= 14; y += 4.5) {
    const halfW = Math.sqrt(Math.max(0, R * R - y * y))
    for (let x = -halfW; x <= halfW; x += 4.5) {
      sunDots.push({ x: cx + x, y: cy + y, r: 1.3 })
    }
  }
  const waterLines = [108, 114, 120, 127, 134, 142]

  return (
    <svg viewBox="0 0 260 156" className="mx-auto w-full max-w-[260px]">
      {sunDots.map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r={d.r} fill={sunHex} opacity={0.52} />
      ))}
      {waterLines.map((y, idx) => {
        const half = 48 - idx * 6
        return (
          <line
            key={y}
            x1={cx - half}
            y1={y}
            x2={cx + half}
            y2={y}
            stroke={sunHex}
            strokeWidth={2.2}
            strokeDasharray="6 4 2 4"
            strokeLinecap="round"
            opacity={0.58 - idx * 0.06}
          />
        )
      })}
    </svg>
  )
}

function ExpandableDetails({ details }: { details?: CardDetails }) {
  const [open, setOpen] = useState(false)
  if (!details) return null
  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--ol-card-muted)] transition-colors hover:text-[var(--ol-card-fg)]"
      >
        <span>{details.summary}</span>
        <ChevronDown size={13} className={cn('transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="mt-2 rounded-2xl bg-[var(--ol-card-inner-soft)] px-3.5 py-2.5 text-[12px] text-[var(--ol-card-muted)]">
          {details.content}
        </div>
      )}
    </div>
  )
}

export function MetricCard({
  payload,
  details,
}: {
  title?: string
  payload: MetricPayload
  actions?: CardAction[]
  details?: CardDetails
}) {
  if (payload.visual?.kind === 'swatch') {
    const { hex, bgHex, sunHex } = payload.visual
    return (
      <section
        className="overflow-hidden rounded-[26px] p-6 transition-colors duration-300"
        style={{ backgroundColor: bgHex }}
      >
        <div className="py-2">
          <SunsetVisual sunHex={sunHex} />
        </div>
        <div className="mt-2 text-[40px] leading-[46px] font-semibold tracking-[-0.025em] text-[#111111]/85 tabular-nums">
          {hex}
        </div>
      </section>
    )
  }

  if (payload.visual?.kind === 'dinner_split') {
    return (
      <section className="overflow-hidden rounded-[26px] bg-[var(--ol-card-mint)] p-6 text-[var(--ol-card-fg)]">
        <div className="py-2">
          <DinnerSplitVisual people={payload.visual.people} hasTip={payload.visual.hasTip} />
        </div>
        <div className="mt-2 text-[44px] leading-[48px] font-semibold tracking-[-0.025em] tabular-nums">
          {payload.visual.perPerson}
        </div>
        <p className="mt-1 text-[14px] text-[var(--ol-card-muted)]">{payload.visual.subtitle}</p>
        <ExpandableDetails details={details} />
      </section>
    )
  }

  if (payload.visual?.kind === 'route_globe') {
    return (
      <section className="overflow-hidden rounded-[26px] bg-[var(--ol-card-ice)] p-6 text-[var(--ol-card-fg)]">
        <div className="py-1">
          <RouteGlobeVisual />
        </div>
        <div className="mt-2 text-[44px] leading-[48px] font-semibold tracking-[-0.025em] tabular-nums">
          {payload.visual.distance}
        </div>
        <p className="mt-1 text-[14px] text-[var(--ol-card-muted)]">{payload.visual.subtitle}</p>
      </section>
    )
  }

  return (
    <section className="rounded-[26px] bg-[var(--ol-card-warm)] p-6 text-[var(--ol-card-fg)]">
      <div className="flex items-baseline gap-2">
        <span className="text-[44px] leading-[48px] font-semibold tracking-[-0.025em] tabular-nums">
          {payload.value}
        </span>
        {payload.unit && <span className="text-[16px] font-medium text-[var(--ol-card-muted)]">{payload.unit}</span>}
      </div>
      <p className="mt-1 text-[14px] text-[var(--ol-card-muted)]">{payload.label}</p>
      <ExpandableDetails details={details} />
    </section>
  )
}

const dotColor = {
  default: 'bg-[#94A3B8]',
  success: 'bg-[#34D399]',
  warning: 'bg-[#FBBF24]',
  danger: 'bg-[#F87171]',
}

export function StatusDigestCard({
  payload,
  onSelectPrompt,
}: {
  title?: string
  payload: StatusDigestPayload
  actions?: CardAction[]
  details?: CardDetails
  onSelectPrompt?: (prompt: string) => void
}) {
  return (
    <section className="relative overflow-hidden rounded-[26px] bg-[var(--ol-card-night)] p-6 text-[#FFFFFF]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          backgroundImage: 'radial-gradient(#93C5FD 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />
      <div className="relative">
        <div className="flex items-center justify-between text-[12px] text-[#94A3B8]">
          <span>{payload.timestamp ?? 'Just now'}</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-[#FBBF24]" />
            <span>{payload.status === 'ok' ? 'All Clear' : payload.status === 'attention' ? 'Attention' : 'Alert'}</span>
          </span>
        </div>

        <p className="mt-3 text-[24px] leading-[32px] font-semibold tracking-[-0.015em] text-[#FFFFFF]">
          {payload.headline}
        </p>

        <div className="mt-5 flex flex-col gap-2.5">
          {payload.highlights.map((item) =>
            onSelectPrompt ? (
              <button
                key={item.label}
                type="button"
                onClick={() => onSelectPrompt(item.label)}
                className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl bg-[#FFFFFF]/8 px-3.5 py-2.5 text-left transition-colors hover:bg-[#FFFFFF]/14 focus-visible:ring-2 focus-visible:ring-[#FFFFFF]/40 focus-visible:outline-none"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className={cn('size-2 shrink-0 rounded-full', dotColor[item.tone ?? 'default'])} />
                  <span className="truncate text-[13px] font-medium text-[#FFFFFF]">{item.label}</span>
                </div>
                <span className="shrink-0 text-[13px] text-[#CBD5E1] tabular-nums">{item.detail}</span>
              </button>
            ) : (
              <div key={item.label} className="flex items-center justify-between gap-3 rounded-2xl bg-[#FFFFFF]/8 px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className={cn('size-2 shrink-0 rounded-full', dotColor[item.tone ?? 'default'])} />
                  <span className="truncate text-[13px] font-medium text-[#FFFFFF]">{item.label}</span>
                </div>
                <span className="shrink-0 text-[13px] text-[#CBD5E1] tabular-nums">{item.detail}</span>
              </div>
            ),
          )}
        </div>
      </div>
    </section>
  )
}

export function ComparisonCard({
  payload,
  onSelectPrompt,
}: {
  title?: string
  payload: ComparisonPayload
  actions?: CardAction[]
  details?: CardDetails
  onSelectPrompt?: (prompt: string) => void
}) {
  return (
    <section className="rounded-[26px] bg-[var(--ol-card-warm)] p-6 text-[var(--ol-card-fg)]">
      {payload.verdict && (
        <p className="text-[20px] leading-[28px] font-semibold tracking-[-0.015em] text-[var(--ol-card-fg)]">
          {payload.verdict}
        </p>
      )}

      <div className="mt-4 overflow-x-auto rounded-2xl bg-[var(--ol-card-inner)] p-2 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr>
              <th className="px-3 py-2 text-[11px] font-medium text-[var(--ol-card-muted)]" />
              {payload.items.map((item) => (
                <th key={item.id} className="px-3 py-2">
                  {onSelectPrompt ? (
                    <button
                      type="button"
                      onClick={() => onSelectPrompt(item.name)}
                      className="flex cursor-pointer items-center gap-1.5 rounded-lg px-1 py-0.5 transition-colors hover:bg-[var(--ol-card-inner-soft)] focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none"
                    >
                      <span className="text-[13px] font-semibold text-[var(--ol-card-fg)]">{item.name}</span>
                      {item.recommended && (
                        <span className="rounded-full bg-[var(--ol-card-pill-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--ol-card-pill-fg)]">
                          {item.badge ?? 'Pick'}
                        </span>
                      )}
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13px] font-semibold text-[var(--ol-card-fg)]">{item.name}</span>
                      {item.recommended && (
                        <span className="rounded-full bg-[var(--ol-card-pill-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--ol-card-pill-fg)]">
                          {item.badge ?? 'Pick'}
                        </span>
                      )}
                    </div>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {payload.dimensions.map((dim) => (
              <tr key={dim.label} style={{ borderTop: '1px solid var(--ol-card-row-border)' }}>
                <td className="px-3 py-2.5 text-[12px] font-medium text-[var(--ol-card-muted)]">{dim.label}</td>
                {payload.items.map((item) => {
                  const val = dim.values[item.id]
                  return (
                    <td key={item.id} className="px-3 py-2.5 text-[13px] text-[var(--ol-card-fg)] tabular-nums">
                      {typeof val === 'boolean' ? (
                        val ? (
                          <Check size={15} className="text-[#10B981]" />
                        ) : (
                          <X size={15} className="text-[var(--ol-card-muted)] opacity-45" />
                        )
                      ) : (
                        <span>{val ?? '—'}</span>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export function TimelineCard({
  payload,
}: {
  title?: string
  payload: TimelinePayload
  actions?: CardAction[]
  details?: CardDetails
}) {
  return (
    <section className="rounded-[26px] bg-[var(--ol-card-lavender)] p-6 text-[var(--ol-card-fg)]">
      <div className="grid gap-2.5 sm:grid-cols-3">
        {payload.steps.map((step, index) => {
          const isCurrent = step.state === 'current'
          const isDone = step.state === 'done'
          return (
            <div
              key={`${step.timeOrStep}-${index}`}
              className={cn(
                'rounded-2xl px-4 py-3.5 transition-all',
                isCurrent ? 'bg-[var(--ol-card-inner)] shadow-[0_4px_16px_rgba(17,24,39,0.06)]' : 'bg-[var(--ol-card-inner-soft)]',
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-semibold text-[var(--ol-card-muted)] tabular-nums">
                  {step.timeOrStep}
                </span>
                <span
                  className={cn(
                    'size-2 rounded-full',
                    isDone ? 'bg-[#10B981]' : isCurrent ? 'bg-[#6366F1]' : 'bg-[var(--ol-card-muted)] opacity-35',
                  )}
                />
              </div>
              <div className="mt-1.5 text-[14px] font-semibold text-[var(--ol-card-fg)]">{step.title}</div>
              {step.note && <p className="mt-0.5 text-[12px] text-[var(--ol-card-muted)]">{step.note}</p>}
            </div>
          )
        })}
      </div>
    </section>
  )
}

export function ChartCard({ payload }: { title?: string; payload: ChartPayload }) {
  const points = payload.points.slice(0, 12)
  const values = points.map((p) => (Number.isFinite(p.value) ? p.value : 0))
  const max = Math.max(1, ...values)
  const min = Math.min(0, ...values)
  const span = Math.max(1, max - min)
  const width = 320
  const height = 110
  const padX = 16
  const stepX = points.length > 1 ? (width - padX * 2) / (points.length - 1) : 0

  return (
    <section className="rounded-[26px] bg-[var(--ol-card-ice)] p-6 text-[var(--ol-card-fg)]">
      {points.length > 0 && (payload.kind === 'line' ? (
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible">
          {points.length > 1 && (
            <polyline
              fill="none"
              stroke="#4F7DF3"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={points
                .map((p, i) => {
                  const v = Number.isFinite(p.value) ? p.value : 0
                  return `${padX + i * stepX},${height - 16 - ((v - min) / span) * (height - 32)}`
                })
                .join(' ')}
            />
          )}
          {points.map((p, i) => {
            const v = Number.isFinite(p.value) ? p.value : 0
            const cx = points.length === 1 ? width / 2 : padX + i * stepX
            const cy = height - 16 - ((v - min) / span) * (height - 32)
            return (
              <g key={`${p.label}-${i}`}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={p.highlight ? 4.5 : 3}
                  fill={p.highlight ? '#EF4444' : '#4F7DF3'}
                />
                <text
                  x={cx}
                  y={height - 1}
                  textAnchor="middle"
                  fontSize="10"
                  fill="currentColor"
                  opacity={0.55}
                >
                  {p.label}
                </text>
              </g>
            )
          })}
        </svg>
      ) : (
        <div className="flex h-28 items-stretch gap-2.5 pt-2">
          {points.map((p, i) => {
            const v = Math.max(0, Number.isFinite(p.value) ? p.value : 0)
            return (
              <div key={`${p.label}-${i}`} className="flex h-full flex-1 flex-col items-center gap-1.5">
                <div className="flex w-full flex-1 items-end">
                  <div
                    className={cn(
                      'w-full rounded-t-xl transition-all',
                      p.highlight ? 'bg-[#4F7DF3]' : 'bg-[#4F7DF3]/35',
                    )}
                    style={{ height: `${Math.max(10, Math.round((v / max) * 100))}%` }}
                  />
                </div>
                <span className="truncate text-[11px] text-[var(--ol-card-muted)] tabular-nums">{p.label}</span>
              </div>
            )
          })}
        </div>
      ))}

      <div className="mt-4 text-[32px] leading-[38px] font-semibold tracking-[-0.02em] tabular-nums">
        {payload.headline}
      </div>
      {payload.subtitle && <p className="mt-1 text-[13px] text-[var(--ol-card-muted)]">{payload.subtitle}</p>}
    </section>
  )
}

export function WorldClockCard({ payload }: { title?: string; payload: WorldClockPayload }) {
  const hourDeg = payload.hourAngle ?? 126
  const minuteDeg = payload.minuteAngle ?? 72

  return (
    <section className="relative overflow-hidden rounded-[26px] bg-[var(--ol-card-night)] p-6 text-[#FFFFFF]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          backgroundImage: 'radial-gradient(#93C5FD 1px, transparent 1px)',
          backgroundSize: '26px 26px',
        }}
      />
      <div className="relative">
        <div className="flex justify-center py-2">
          <svg viewBox="0 0 100 100" className="size-24">
            <circle cx="50" cy="50" r="42" fill="#FFFFFF" fillOpacity="0.06" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1.5" />
            <line
              x1="50"
              y1="50"
              x2="50"
              y2="27"
              stroke="#FFFFFF"
              strokeWidth="2.6"
              strokeLinecap="round"
              transform={`rotate(${hourDeg} 50 50)`}
            />
            <line
              x1="50"
              y1="50"
              x2="50"
              y2="18"
              stroke="#93C5FD"
              strokeWidth="1.8"
              strokeLinecap="round"
              transform={`rotate(${minuteDeg} 50 50)`}
            />
            <circle cx="50" cy="50" r="3" fill="#FFFFFF" />
          </svg>
        </div>

        <div className="mt-2 text-[40px] leading-[46px] font-semibold tracking-[-0.025em] tabular-nums">
          {payload.primaryTime}
        </div>
        <p className="mt-0.5 text-[14px] text-[#94A3B8]">
          {payload.subtitle ?? payload.primaryCity}
        </p>

        {payload.others && payload.others.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {payload.others.map((o) => (
              <div key={o.city} className="rounded-2xl bg-[#FFFFFF]/8 px-3 py-1.5 text-[12px]">
                <span className="text-[#94A3B8]">{o.city} </span>
                <span className="font-semibold text-[#FFFFFF] tabular-nums">{o.time}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

export function EntityGridCard({
  payload,
  onSelectPrompt,
}: {
  title?: string
  payload: EntityGridPayload
  onSelectPrompt?: (prompt: string) => void
}) {
  const items = payload.items.slice(0, 8)
  return (
    <section className="rounded-[26px] bg-[var(--ol-card-warm)] p-6 text-[var(--ol-card-fg)]">
      {payload.headline && (
        <p className="mb-4 text-[20px] leading-[28px] font-semibold tracking-[-0.015em] text-[var(--ol-card-fg)]">
          {payload.headline}
        </p>
      )}
      <div className="grid gap-2.5 sm:grid-cols-2">
        {items.map((item, index) => {
          const inner = (
            <>
              <div className="flex items-start justify-between gap-2">
                <span className="text-[14px] font-semibold text-[var(--ol-card-fg)]">{item.title}</span>
                {item.tag && (
                  <span className="shrink-0 rounded-full bg-[var(--ol-card-pill-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--ol-card-pill-fg)]">
                    {item.tag}
                  </span>
                )}
              </div>
              {item.subtitle && <p className="mt-1 text-[12px] text-[var(--ol-card-muted)]">{item.subtitle}</p>}
              {item.meta && <div className="mt-2 text-[12px] font-medium text-[var(--ol-card-fg)] tabular-nums">{item.meta}</div>}
            </>
          )
          return onSelectPrompt ? (
            <button
              key={`${item.title}-${index}`}
              type="button"
              onClick={() => onSelectPrompt(item.title)}
              className="cursor-pointer rounded-2xl bg-[var(--ol-card-inner)] p-3.5 text-left shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition-transform duration-100 hover:scale-[1.01] focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none"
            >
              {inner}
            </button>
          ) : (
            <div key={`${item.title}-${index}`} className="rounded-2xl bg-[var(--ol-card-inner)] p-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
              {inner}
            </div>
          )
        })}
      </div>
    </section>
  )
}

export function GenerativeCard({
  card,
  onSelectPrompt,
}: {
  card: CardSchema
  onSelectPrompt?: (prompt: string) => void
}): ReactNode {
  switch (card.type) {
    case 'metric':
      return <MetricCard title={card.title} payload={card.payload} actions={card.actions} details={card.details} />
    case 'status_digest':
      return <StatusDigestCard title={card.title} payload={card.payload} actions={card.actions} details={card.details} onSelectPrompt={onSelectPrompt} />
    case 'comparison':
      return <ComparisonCard title={card.title} payload={card.payload} actions={card.actions} details={card.details} onSelectPrompt={onSelectPrompt} />
    case 'timeline':
      return <TimelineCard title={card.title} payload={card.payload} actions={card.actions} details={card.details} />
    case 'chart':
      return <ChartCard title={card.title} payload={card.payload} />
    case 'world_clock':
      return <WorldClockCard title={card.title} payload={card.payload} />
    case 'entity_grid':
      return <EntityGridCard title={card.title} payload={card.payload} onSelectPrompt={onSelectPrompt} />
  }
}
