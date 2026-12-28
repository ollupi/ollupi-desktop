import { Button, cn, useTooltip } from '@ollupi/ui'
import { ArrowUpRight, CircleAlert, CircleCheck, Download, RotateCw } from 'lucide-react'
import { RELEASES_URL, type UpdateState } from '../../../../shared/ipc'
import { putOff, updateVersion, useUpdate } from '../../domains/update'
import { useLocale, useT, type Messages } from '../../i18n'
import { fileSize } from '../../i18n/format'
import { desktop } from '../../platform/desktop'

/** Asks before an update is downloaded, then shows it through to the
 * restart. Sits at the foot of the sidebar, out of the conversation's way,
 * while there is a release to act on that the person has not put off. */
export function UpdatePrompt() {
  const state = useUpdate((s) => s.state)
  const later = useUpdate((s) => s.putOff)
  const m = useT().shell.update
  const version = updateVersion(state)
  if (!version || version === later || state.status === 'checking') return null
  const failed = state.status === 'failed'
  const Icon = failed ? CircleAlert : state.status === 'ready' ? CircleCheck : Download
  return (
    <div className="mb-1 flex flex-col gap-2 rounded-xl bg-canvas p-3 text-ui text-fg motion-safe:animate-enter">
      <div className="flex items-start gap-2">
        <Icon size={16} className={cn('mt-0.5 shrink-0', failed ? 'text-danger' : 'text-ink')} aria-hidden />
        <div className="min-w-0 flex-1">
          <div role={failed ? 'alert' : 'status'} className={cn('font-semibold wrap-anywhere', failed && 'text-danger')}>
            {headline(state, m)}
          </div>
          <UpdateDetail state={state} />
        </div>
      </div>
      {state.status === 'downloading' && <Progress received={state.received} total={state.total} />}
      <div className="flex flex-wrap items-center justify-end gap-1">
        <Notes version={version} />
        <Button size="sm" variant="ghost" onClick={() => putOff(version)}>{m.later}</Button>
        <Action state={state} />
      </div>
    </div>
  )
}

function Notes({ version }: { version: string }) {
  const t = useT().shell.update
  return (
    <a href={`${RELEASES_URL}/tag/v${version}`} target="_blank" rel="noopener noreferrer"
      className="mr-auto inline-flex min-h-6 items-center gap-1 rounded text-small text-fg-muted hover:text-fg hover:underline focus-visible:ring-2 focus-visible:ring-focus">
      {t.notes}<ArrowUpRight size={12} aria-hidden />
    </a>
  )
}

/** Keep the remedy in view even when an installer path or diagnostic is long. */
function UpdateDetail({ state }: { state: UpdateState }) {
  const t = useT().shell.update
  if (state.status === 'ready') return <p className="mt-1 text-small text-fg-muted">{t.readyHint}</p>
  if (state.status !== 'failed') return null
  const failure = state.failure
  const location = failure.kind === 'location'
  return (
    <div className="mt-1 text-small text-fg-muted">
      {location && <p>{t.location}</p>}
      <details open={!location}>
        <summary className="cursor-pointer hover:text-fg">{location ? t.path : t.details}</summary>
        <div className="selectable mt-1 max-h-20 overflow-y-auto rounded-lg bg-surface p-2 wrap-anywhere">
          {location ? failure.path : failure.message}
        </div>
      </details>
    </div>
  )
}

export function UpdateNote() {
  const state = useUpdate((s) => s.state)
  const m = useT().shell.update
  if (state.status === 'idle') return null
  const version = updateVersion(state)
  const failed = state.status === 'failed'
  return (
    <div className="selectable text-small text-fg-muted wrap-anywhere">
      <div className="flex flex-wrap items-center gap-x-2">
        <span role={failed ? 'alert' : 'status'} className={cn(failed && 'text-danger')}>{headline(state, m)}</span>
        {version && <Notes version={version} />}
      </div>
      <UpdateDetail state={state} />
    </div>
  )
}

export function UpdateAction() {
  return <Action state={useUpdate((s) => s.state)} />
}

export function UpdateProgress() {
  const state = useUpdate((s) => s.state)
  return state.status === 'downloading' ? <Progress received={state.received} total={state.total} /> : null
}

/** The one step the state allows: check, download, restart or retry. */
function Action({ state }: { state: UpdateState }) {
  const m = useT().shell.update
  const channels = useTooltip({ label: m.channels })
  switch (state.status) {
    case 'idle':
    case 'latest':
    case 'checking':
      return (
        <>
          <Button size="sm" icon={<RotateCw size={14} />} loading={state.status === 'checking'} onClick={() => void desktop.update.check()} {...channels.trigger}>
            {m.check}
          </Button>
          {channels.tooltip}
        </>
      )
    case 'available':
      return (
        <Button size="sm" variant="primary" icon={<Download size={14} />} onClick={() => void desktop.update.download()}>
          {m.install}
        </Button>
      )
    case 'ready':
      return (
        <Button size="sm" variant="primary" onClick={() => void desktop.update.restart()}>
          {m.restart}
        </Button>
      )
    case 'failed':
      return (
        <Button size="sm" onClick={() => void (state.version ? desktop.update.download() : desktop.update.check())}>
          {m.retry}
        </Button>
      )
    case 'downloading':
    case 'unsupported':
      return null
  }
}

function Progress({ received, total }: { received: number; total: number }) {
  const locale = useLocale((s) => s.locale)
  const t = useT().shell.update
  const pct = total > 0 ? Math.min(100, Math.floor((received * 100) / total)) : undefined
  return (
    <div className="flex items-center gap-2 text-small text-fg-muted tabular-nums">
      <span>{fileSize(locale, received)}{total > 0 && ` / ${fileSize(locale, total)}`}</span>
      <div role="progressbar" aria-label={t.progress} aria-valuenow={pct} className="h-1.5 min-w-8 flex-1 overflow-hidden rounded-full bg-ink/15">
        {pct !== undefined && <div className="h-full rounded-full bg-ink motion-safe:transition-[width]" style={{ width: `${pct}%` }} />}
      </div>
      {pct !== undefined && <span className="font-medium text-fg">{pct}%</span>}
    </div>
  )
}

function headline(state: UpdateState, m: Messages['shell']['update']): string {
  switch (state.status) {
    case 'unsupported':
      return m.unsupported
    case 'idle':
      return m.idle
    case 'checking':
      return m.checking
    case 'latest':
      return m.latest
    case 'available':
      return m.available(state.version)
    case 'downloading':
      return state.total > 0 && state.received >= state.total ? m.preparing(state.version) : m.downloading(state.version)
    case 'ready':
      return m.ready(state.version)
    case 'failed':
      return state.version ? m.downloadFailed(state.version) : m.checkFailed
  }
}
