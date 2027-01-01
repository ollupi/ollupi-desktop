// Token use over the last days: the total and what it is made of, a bar per
// day, and where the tokens went by workspace, by API and by model. The engine
// counts each model call as it runs, so this page only reads.

import { formatTokens } from '@ollupi/core'
import type { UsageRow } from '@ollupi/protocol'
import { Button, Badge, Callout, cn, EmptyState, IconButton, Input, Loader, Tabs } from '@ollupi/ui'
import { ChartColumn, RotateCw } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { dayKey, selectedRange, tokensOf, usageRange, useUsage, type UsagePeriod, type UsageTotals } from '../../domains/usage'
import { useModels } from '../../domains/models'
import { useWorkspaces } from '../../domains/workspaces'
import { useLocale, useT } from '../../i18n'
import { workspaceCaption } from '../../i18n/format'
import { desktop } from '../../platform/desktop'
import { providerOf } from '../common/modelName'

const periods: UsagePeriod[] = ['today', 'd7', 'd30', 'month', 'custom']

export function UsageSection() {
  const m = useT()
  const t = m.settings.usage
  const [group, setGroup] = useState<'workspace' | 'model' | 'provider'>('workspace')
  const [period, setPeriod] = useState<UsagePeriod>('d7')
  const today = dayKey(new Date())
  const [start, setStart] = useState(() => usageRange(7).keys[0]!)
  const [end, setEnd] = useState(today)
  const range = useMemo(() => selectedRange(period, start, end, new Date(today + 'T12:00:00')), [period, start, end, today])
  const { usage, refresh } = useUsage(range)
  const shown = usage.status === 'ready' && usage.usage.day[0]?.key === range?.keys[0]
    && usage.usage.day.at(-1)?.key === range?.keys.at(-1) ? usage.usage : undefined
  const calls = shown?.day.reduce((n, row) => n + row.calls, 0) ?? 0
  const workspaces = useWorkspaces((s) => s.list)
  // The APIs config serves now: a row of one no longer listed is still shown,
  // marked, since its tokens were used all the same.
  const served = new Set(useModels((s) => s.list).map((m) => providerOf(m.connection)))

  const workspaceLabel = (id: string) => {
    if (!id) return t.noWorkspace
    const found = workspaces.find((w) => w.id === id)
    return found ? workspaceCaption(m, found) : t.unknownWorkspace
  }
  const modelLabel = (row: UsageRow) => {
    if (!row.key) return t.unknownModel
    return row.provider ? `${row.provider} · ${row.key}` : row.key
  }
  const apiLabel = (row: UsageRow) => row.key || t.unknownProvider
  // Nothing is marked while the model list has not arrived yet.
  const removed = (api: string | undefined) => (api && served.size > 0 && !served.has(api) ? <Badge>{t.deletedApi}</Badge> : null)

  return (
    <div className="@container/usage flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div className="-m-1 min-w-0 overflow-x-auto p-1 whitespace-nowrap">
          <Tabs<UsagePeriod>
            label={t.period}
            tabs={periods.map((id) => ({ id, label: t.periods[id] }))}
            value={period}
            onChange={setPeriod}
          />
        </div>
        <IconButton label={m.common.reload} disabled={!range || usage.status === 'offline' || usage.status === 'loading'} onClick={refresh}>
          <RotateCw size={14} />
        </IconButton>
      </div>
      {period === 'custom' && (
        <div className="flex flex-wrap items-center gap-3 text-small text-fg-muted">
          <label className="flex items-center gap-2">
            {t.startDate}
            <Input type="date" className="w-auto" value={start} max={today} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label className="flex items-center gap-2">
            {t.endDate}
            <Input type="date" className="w-auto" value={end} min={start} max={today} onChange={(e) => setEnd(e.target.value)} />
          </label>
        </div>
      )}
      {!range ? (
        <Callout tone="warning">{t.invalidDates}</Callout>
      ) : usage.status === 'offline' ? (
        <Callout tone="warning">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 flex-1">{t.offline}</span>
            <Button size="sm" onClick={() => void desktop.backend.restart()}>
              {m.common.restartBackend}
            </Button>
          </div>
        </Callout>
      ) : usage.status === 'failed' ? (
        <Callout tone="danger">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 flex-1 wrap-anywhere">{t.failed(usage.error)}</span>
            <Button size="sm" onClick={refresh}>
              {t.retry}
            </Button>
          </div>
        </Callout>
      ) : !shown ? (
        <Loader label={t.loading} />
      ) : shown.provider.length === 0 ? (
        <EmptyState icon={<ChartColumn size={20} />} title={t.empty.title}>
          {t.empty.hint}
        </EmptyState>
      ) : (
        <>
          <div className="management-card grid grid-cols-1 gap-6 p-4 @min-[480px]/usage:grid-cols-[minmax(176px,2fr)_minmax(0,3fr)] @2xl/usage:gap-10 @2xl/usage:p-5">
            <Total totals={shown.totals} calls={calls} />
            <DayChart key={shown.day[0]?.key} rows={shown.day} />
          </div>
          <section className="management-card flex min-w-0 flex-col gap-3 p-4 @2xl/usage:p-5">
            <div className="-m-1 overflow-x-auto p-1 whitespace-nowrap">
              <Tabs<typeof group>
                label={t.breakdown}
                tabs={[{ id: 'workspace', label: t.byWorkspace }, { id: 'model', label: t.byModel }, { id: 'provider', label: t.byApi }]}
                value={group}
                onChange={setGroup}
              />
            </div>
            <div role="tabpanel" id={`panel-${group}`} aria-labelledby={`tab-${group}`}>
              {group === 'workspace' && <Breakdown rows={shown.workspace} label={(row) => workspaceLabel(row.key)} />}
              {group === 'provider' && <Breakdown rows={shown.provider} label={apiLabel} mark={(row) => removed(row.key)} />}
              {group === 'model' && <Breakdown rows={shown.model} label={modelLabel} mark={(row) => removed(row.provider)} />}
            </div>
          </section>
          <p className="text-small text-fg-subtle">{t.note}</p>
        </>
      )}
    </div>
  )
}

/** The tokens a call sends and gets back, as the parts of one total: the
 * cached input first in a lighter step of the input's colour, then what the
 * call wrote to the cache, the rest of the input, and the output. */
function Total({ totals, calls }: { totals: UsageTotals; calls: number }) {
  const m = useT()
  const t = m.settings.usage
  const c = m.conversation.context
  const parts = [
    { key: 'cached', label: c.cachedInput, tokens: totals.cached, color: 'bg-chart-1/45' },
    { key: 'cacheWrite', label: c.cacheWriteInput, tokens: totals.cacheWrite, color: 'bg-chart-1/70' },
    { key: 'uncached', label: c.uncachedInput, tokens: Math.max(0, totals.input - totals.cached - totals.cacheWrite), color: 'bg-chart-1' },
    { key: 'output', label: c.output, tokens: totals.output, color: 'bg-chart-2' },
  ].filter((p) => p.tokens > 0)
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
          <h3 className="text-ui font-semibold text-fg">{t.summary}</h3>
          <span className="text-small text-fg-muted tabular-nums">{t.calls(calls)}</span>
        </div>
        <span className="flex items-baseline gap-1.5">
          {totals.total === 0 && calls > 0 ? <span className="text-display">{t.unreported}</span> : (
            <>
              <span className="text-[34px] leading-[40px] font-semibold tracking-tight text-fg tabular-nums" title={String(totals.total)}>{formatTokens(totals.total)}</span>
              <span className="text-small text-fg-muted">{t.unit}</span>
            </>
          )}
        </span>
      </div>
      {parts.length > 0 && <div
        className="flex h-2 gap-0.5 overflow-hidden rounded-full"
        role="img"
        aria-label={parts.map((p) => `${p.label} ${formatTokens(p.tokens)}`).join(', ')}
      >
        {parts.map((p) => (
          <div
            key={p.key}
            title={`${p.label} · ${formatTokens(p.tokens)}`}
            className={cn('min-w-0.5', p.color)}
            style={{ width: `${(p.tokens / totals.total) * 100}%` }}
          />
        ))}
      </div>}
      <ul className="flex flex-col gap-1 text-small">
        {parts.map((p) => (
          <li key={p.key} className="flex items-center gap-1.5">
            <span className={cn('size-2.5 shrink-0 rounded-sm', p.color)} />
            <span className="text-fg-muted">{p.label}</span>
            <span className="ml-auto font-medium text-fg tabular-nums" title={String(p.tokens)}>{formatTokens(p.tokens)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The peak is the initial selection. Only the selected day is a tab stop,
 * even when the date range is long. Hover previews without changing it. */
function DayChart({ rows }: { rows: UsageRow[] }) {
  const m = useT()
  const t = m.settings.usage
  const output = m.conversation.context.output
  const locale = useLocale((s) => s.locale)
  const peak = rows.reduce((best, row, i) => tokensOf(row) > tokensOf(rows[best]!) ? i : best, 0)
  const [selected, setSelected] = useState(peak)
  const [hovered, setHovered] = useState<number>()
  const current = hovered ?? selected
  const day = rows[current]!
  const highest = tokensOf(rows[peak]!)
  const last = rows.length - 1
  const today = dayKey(new Date())
  const date = (key: string) => new Date(key + 'T12:00:00')
  const value = (row: UsageRow) => row.calls > 0 && !tokensOf(row) ? t.unreported : formatTokens(tokensOf(row))
  const detail = (row: UsageRow) => [
    date(row.key).toLocaleDateString(locale, { dateStyle: 'medium' }), t.calls(row.calls),
    row.calls && !tokensOf(row) ? t.unreported : `${t.input} ${row.inputTokens.toLocaleString(locale)} · ${output} ${row.outputTokens.toLocaleString(locale)}`,
  ].join(' · ')
  const step = rows.length <= 7 ? 1 : Math.min(6, Math.ceil(rows.length / 5))

  return (
    <section className="flex min-w-0 flex-col justify-between gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-ui">
        <h3 className="font-semibold text-fg">{t.byDay}</h3>
        <span className="flex items-baseline gap-2 text-small text-fg-muted tabular-nums">
          {highest > 0 && tokensOf(day) === highest && <span>{t.peak}</span>}
          {date(day.key).toLocaleDateString(locale, { month: 'short', day: 'numeric' })}
          <strong className="text-ui font-semibold text-fg">{value(day)}</strong>
        </span>
      </div>
      <div
        role="group"
        aria-label={t.chartLabel(rows.length)}
        className="flex min-w-0 overflow-x-auto [scrollbar-width:thin]"
        onMouseLeave={() => setHovered(undefined)}
      >
        {rows.map((row, i) => {
          const total = tokensOf(row)
          const label = i === last || (i % step === 0 && last - i >= (step === 6 ? 5 : step))
          const text = detail(row)
          return (
            <button
              type="button"
              key={row.key}
              aria-label={text}
              title={text}
              aria-pressed={i === selected}
              tabIndex={i === selected ? 0 : -1}
              onMouseEnter={() => setHovered(i)}
              onClick={() => setSelected(i)}
              onFocus={() => { setHovered(undefined); setSelected(i) }}
              onKeyDown={(event) => {
                const to = event.key === 'ArrowLeft' ? i - 1 : event.key === 'ArrowRight' ? i + 1
                  : event.key === 'Home' ? 0 : event.key === 'End' ? last : undefined
                if (to === undefined) return
                event.preventDefault()
                event.currentTarget.parentElement?.querySelectorAll('button')[to]?.focus()
              }}
              className={cn('flex flex-1 flex-col items-center gap-1 rounded-md focus-visible:inset-ring-2 focus-visible:inset-ring-focus focus-visible:outline-none', rows.length <= 7 ? 'min-w-9' : 'min-w-2')}
            >
              <span className="relative flex h-28 w-full justify-center border-b border-line px-px @2xl/usage:h-32">
                <span className="absolute inset-x-0 top-1/2 border-t border-dashed border-line" />
                <span className={cn('relative flex w-full max-w-9 flex-col justify-end rounded-t-md', current === i && 'bg-ink/10')}>
                  {total > 0 && (
                    <span className={cn('flex min-h-1 w-full flex-col overflow-hidden rounded-t-sm', current !== i && 'opacity-65')} style={{ height: `${(total / highest) * 100}%` }}>
                      <span className="bg-chart-2" style={{ flexGrow: row.outputTokens }} />
                      <span className="bg-chart-1" style={{ flexGrow: row.inputTokens }} />
                    </span>
                  )}
                </span>
              </span>
              <span className={cn('h-4 text-caption whitespace-nowrap tabular-nums', current === i ? 'font-semibold text-ink' : 'text-fg-subtle', rows.length > 7 && i === 0 && 'self-start', rows.length > 7 && i === last && 'self-end')}>
                {label && (row.key === today ? t.today : date(row.key).toLocaleDateString(locale, { month: 'numeric', day: 'numeric' }))}
              </span>
            </button>
          )
        })}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-fg-muted tabular-nums">
        {(!day.calls || tokensOf(day) > 0) && <>
          <span className="inline-flex items-center gap-1"><span className="size-2 rounded-sm bg-chart-1" />{t.input} {formatTokens(day.inputTokens)}</span>
          <span className="inline-flex items-center gap-1"><span className="size-2 rounded-sm bg-chart-2" />{output} {formatTokens(day.outputTokens)}</span>
        </>}
        <span className="ml-auto">{t.calls(day.calls)}</span>
      </div>
    </section>
  )
}

/** A share of the reported tokens in this grouping. Calls with missing
 * usage stay visible, without claiming they used zero tokens. */
function Breakdown({ rows, label, mark }: { rows: UsageRow[]; label: (row: UsageRow) => string; mark?: (row: UsageRow) => ReactNode }) {
  const t = useT().settings.usage
  const locale = useLocale((s) => s.locale)
  const total = rows.reduce((n, row) => n + tokensOf(row), 0)
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })
  return (
    <ul className="divide-y divide-line">
      {rows.map((row) => {
        const tokens = tokensOf(row)
        const name = label(row)
        const missing = tokens === 0 && row.calls > 0
        return (
          <li key={`${row.provider ?? ''}/${row.key}`} className="grid grid-cols-[minmax(0,1fr)_auto_5rem_4rem] items-center gap-x-3 gap-y-2 py-3 text-small tabular-nums first:pt-1 last:pb-1">
            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <span className="min-w-0 truncate text-ui font-medium text-fg" title={name}>{name}</span>
              {mark?.(row)}
            </span>
            <span className="text-right text-fg-muted">{t.calls(row.calls)}</span>
            <span className="text-right text-ui font-semibold text-fg" title={missing ? undefined : String(tokens)}>
              {missing ? t.unreported : formatTokens(tokens)}
            </span>
            <span className="text-right text-fg-muted" title={t.share}>{!missing && total ? percent.format(tokens / total) : '—'}</span>
            {!missing && total > 0 && (
              <span className="col-span-full flex h-1.5 overflow-hidden rounded-full bg-surface" aria-hidden>
                <span className="bg-chart-1" style={{ width: `${(row.inputTokens / total) * 100}%` }} />
                <span className="bg-chart-2" style={{ width: `${(row.outputTokens / total) * 100}%` }} />
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
