import { Button, cn, Switch } from '@ollupi/ui'
import { ChevronDown, Cpu, HardDrive, History, Radio, RotateCw, Sparkles, Trash2, Wrench, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useId, useState, type ReactNode } from 'react'
import type { ServersSettings } from '../../../../shared/ipc'
import { clearAttachments } from '../../domains/attachments'
import { clearHistory } from '../../domains/browser'
import { mediaBytes } from '../../domains/mediaCache'
import { useProfile } from '../../domains/profile'
import { setRedaction, useSettings } from '../../domains/settings'
import { useConnection } from '../../gateway/connection'
import { useLocale, useT } from '../../i18n'
import { fileSize } from '../../i18n/format'
import { desktop } from '../../platform/desktop'
import { openWelcomePreview } from '../backend/BackendScreen'
import { UpdateAction, UpdateNote, UpdateProgress } from '../common/Update'
import { Emblem } from '../common/wolf/Wolf'

// Local rows read independently. CacheRows remounts when the cache scope changes.
function useReading<T>(read: () => Promise<T>) {
  const [result, setResult] = useState<{ value?: T; failed?: boolean }>({})
  const reload = useCallback(async () => {
    setResult((old) => old.failed ? {} : old)
    try {
      setResult({ value: await read() })
    } catch {
      setResult({ failed: true })
    }
  }, [read])
  useEffect(() => { void reload() }, [reload])
  return { ...result, reload }
}

const readVersion = async () => (await desktop.info()).version
const countHistory = () => desktop.browser.history.count()

// A running backend can still be waiting for its gateway connection.
function useServerStatus() {
  const m = useT()
  const backend = useConnection((s) => s.backend)
  const gateway = useConnection((s) => s.gateway)
  const online = backend.status === 'ready' && gateway === 'connected'
  const label = backend.status !== 'ready' || online ? m.settings.general.backendStatus[backend.status]
    : gateway === 'idle' ? m.shell.connection.stopped
    : gateway === 'connecting' ? m.shell.connection.starting : m.shell.connection.reconnecting
  return { backend, online, label }
}

export function General({ servers }: { servers?: ServersSettings }) {
  const m = useT()
  const t = m.settings.general
  const { backend, online, label } = useServerStatus()
  const server = servers?.servers.find((s) => s.id === servers.active)
  const version = useReading(readVersion)
  const history = useReading(countHistory)
  const [clearing, setClearing] = useState(false)
  const [restarting, setRestarting] = useState(false)
  const [restartFailed, setRestartFailed] = useState(false)
  useEffect(() => {
    if (online) setRestartFailed(false)
  }, [online])
  const failed = backend.status === 'failed' || restartFailed

  async function restart() {
    setRestarting(true)
    setRestartFailed(false)
    try {
      await desktop.backend.restart()
    } catch {
      setRestartFailed(true)
    } finally {
      setRestarting(false)
    }
  }

  async function eraseHistory() {
    if (!confirm(t.clearHistoryConfirm)) return
    setClearing(true)
    if (await clearHistory()) await history.reload()
    setClearing(false)
  }

  return (
    <>
      <div className="management-card flex flex-col gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <Emblem className="size-10 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-title font-semibold text-fg">Ollupi</span>
              {version.failed ? (
                <Button size="sm" variant="ghost" onClick={version.reload}>{t.version} · {m.common.retry}</Button>
              ) : (
                <span className="selectable font-mono text-small text-fg-muted [overflow-wrap:anywhere]">{version.value ?? m.common.reading}</span>
              )}
            </div>
            <UpdateNote />
          </div>
          <UpdateAction />
        </div>
        <UpdateProgress />
      </div>
      <div className="management-card @container divide-y divide-line">
        <Row icon={Radio} label={t.status} action={
          <Button size="sm" icon={<RotateCw size={14} />} loading={restarting} onClick={() => void restart()}>
            {m.common.restartBackend}
          </Button>
        }>
          <span role="status" className={cn('inline-flex items-center gap-2 align-middle', failed ? 'text-danger' : 'text-fg')}>
            <span aria-hidden className={cn('size-1.5 rounded-full', failed ? 'bg-danger' : online ? 'bg-ink' : 'bg-line-strong')} />
            {restartFailed ? t.restartFailed : label}
          </span>
          {server && <span className="ml-2">{server.managed ? m.settings.servers.thisMac : server.name}</span>}
        </Row>
        {backend.status === 'ready' && backend.cacheScope && desktop.cache && (
          <CacheRows key={backend.cacheScope} scope={backend.cacheScope} />
        )}
        <Row icon={History} label={t.browserHistory} action={history.failed
          ? <Button size="sm" onClick={history.reload}>{m.common.retry}</Button>
          : <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} className="hover:text-danger"
              aria-label={t.clearHistory + ' · ' + t.browserHistory} disabled={!history.value} loading={clearing} onClick={() => void eraseHistory()}>
              {t.clearHistory}
            </Button>}>
          {history.failed ? <span role="alert" className="text-danger">{t.readFailed}</span>
            : history.value === undefined ? m.common.reading : <>{t.pagesVisited(history.value)} · {t.sharedHistory}</>}
        </Row>
        <Row icon={Sparkles} label={t.welcomeGuide} action={
          <Button size="sm" variant="ghost" onClick={openWelcomePreview}>{t.previewWelcome}</Button>
        }>{t.welcomeGuideHint}</Row>
      </div>
    </>
  )
}

function Row({ icon: Icon, label, children, action }: {
  icon: LucideIcon; label: string; children: ReactNode; action: ReactNode
}) {
  return (
    <dl className="grid min-h-12 grid-cols-[1fr_auto] items-center gap-x-3 px-4 py-2 @[30rem]:grid-cols-[9rem_1fr_auto]">
      <dt className="flex items-center gap-2 text-ui font-medium text-fg">
        <Icon size={16} className="shrink-0 text-fg-muted" aria-hidden />{label}
      </dt>
      <dd className="selectable col-start-1 min-w-0 pl-6 text-small text-fg-muted tabular-nums [overflow-wrap:anywhere] @[30rem]:col-start-2 @[30rem]:pl-0">{children}</dd>
      <dd className="col-start-2 row-span-2 row-start-1 justify-self-end @[30rem]:col-start-3 @[30rem]:row-span-1">{action}</dd>
    </dl>
  )
}

type CacheKind = 'messages' | 'media' | 'all'

function CacheRows({ scope }: { scope: string }) {
  const locale = useLocale((s) => s.locale)
  const m = useT()
  const t = m.settings.general.cache
  const id = useId()
  const [expanded, setExpanded] = useState(false)
  const [busy, setBusy] = useState<CacheKind>()
  const [clearFailed, setClearFailed] = useState(false)
  const measure = useCallback(async () => {
    const [messages, media] = await Promise.all([desktop.cache!.bytes(scope), mediaBytes(scope)])
    return { messages, media, all: messages + media }
  }, [scope])
  const { value: sizes, failed, reload } = useReading(measure)

  async function clear(kind: CacheKind) {
    if (!confirm(t.confirm(t[kind]))) return
    setBusy(kind)
    setClearFailed(false)
    try {
      if (kind !== 'messages') {
        clearAttachments()
        await mediaBytes(scope, true)
      }
      if (kind !== 'media') await desktop.cache!.clear(scope)
    } catch {
      setClearFailed(true)
    } finally {
      // A partial clear changes the total even when the second operation fails.
      await reload()
      setBusy(undefined)
    }
  }

  return (
    <div>
      <Row icon={HardDrive} label={t.local} action={
        failed ? <Button size="sm" onClick={reload}>{m.common.retry}</Button> :
          <Button size="sm" variant="ghost" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}>
            {expanded ? t.collapse : t.manage}
            <ChevronDown size={14} className={cn('motion-safe:transition-transform', expanded && 'rotate-180')} aria-hidden />
          </Button>
      }>
        <span role="status" className={cn(failed ? 'text-danger' : 'text-fg')}>
          {failed ? t.failed : sizes ? fileSize(locale, sizes.all) : m.common.reading}
        </span>
      </Row>
      <div id={id} hidden={!expanded || !sizes} className="px-4 pb-3 pl-10 text-small text-fg-muted">
        {sizes && (sizes.all === 0 ? t.empty : <>
          <div aria-hidden className="mb-2 flex h-1.5 overflow-hidden rounded-full bg-ink/30">
            <div className="bg-ink" style={{ width: `${100 * sizes.messages / sizes.all}%` }} />
          </div>
          {(['messages', 'media'] as const).map((kind) => (
            <div key={kind} className="flex min-h-8 items-center gap-3">
              <span className="flex flex-1 items-center gap-2 text-fg">
                <span aria-hidden className={cn('size-2 shrink-0 rounded-sm', kind === 'messages' ? 'bg-ink' : 'bg-ink/30')} />
                {t[kind]}
              </span>
              <span className="selectable tabular-nums">{fileSize(locale, sizes[kind])}</span>
              <Button size="sm" variant="ghost" className="hover:text-danger" aria-label={t.clear(t[kind])}
                disabled={!!busy || !sizes[kind]} loading={busy === kind} onClick={() => void clear(kind)}>
                {m.settings.general.clearHistory}
              </Button>
            </div>
          ))}
          <div className="mt-1 flex items-center justify-between gap-3 border-t border-line pt-2">
            <span>{t.scope}</span>
            <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} className="text-danger hover:text-danger"
              disabled={!!busy} loading={busy === 'all'} onClick={() => void clear('all')}>{t.clearAll}</Button>
          </div>
        </>)}
      </div>
      {clearFailed && <div role="alert" className="px-4 pb-3 pl-10 text-small text-danger">{t.clearFailed}</div>}
    </div>
  )
}

export function Redaction() {
  const m = useT()
  const t = m.settings.general
  const name = useProfile((s) => s.list.find((p) => p.id === s.current)?.name.trim())
  const { online, label } = useServerStatus()
  const enabled = useSettings((s) => s.settings?.redaction)
  const [saving, setSaving] = useState(false)
  // Only the synchronized settings can tell us whether redaction is enabled.
  const known = online && enabled !== undefined
  const status = !online ? label : !known ? m.common.reading : saving ? t.saving : enabled ? t.on : t.off
  return (
    <div className="management-card divide-y divide-line">
      <div className="flex items-center justify-between gap-4 p-4">
        <div className="min-w-0">
          <div className="text-ui font-medium text-fg">{t.redactionSwitch}</div>
          <div className="mt-1 text-small text-fg-muted [overflow-wrap:anywhere]">{t.redactionScope(name ?? '')}</div>
        </div>
        <div className="flex shrink-0 items-center gap-2 text-small text-fg-muted">
          <span role="status">{status}</span>
          {known && <Switch label={t.redactionSwitch} checked={enabled} disabled={saving} onChange={(on) => {
            setSaving(true)
            void setRedaction(on).finally(() => setSaving(false))
          }} />}
        </div>
      </div>
      {known && <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 px-4 py-3 text-small text-fg-muted">
        <dt className="flex items-start gap-2 text-fg"><Cpu size={16} aria-hidden />{t.modelInput}</dt>
        <dd>{enabled ? t.redactionNote : t.unredacted}</dd>
        <dt className="flex items-start gap-2 text-fg"><Wrench size={16} aria-hidden />{t.originals}</dt>
        <dd>{t.originalsNote}</dd>
      </dl>}
    </div>
  )
}
