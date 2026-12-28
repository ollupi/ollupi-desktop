import { errorMessage } from '@ollupi/client'
import { Button, cn, Dialog, Field, IconButton, Input } from '@ollupi/ui'
import { Check, ChevronRight, Laptop, Pencil, Plus, Server, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { ServerSettings, ServersSettings } from '../../../../shared/ipc'
import { useConnection } from '../../gateway/connection'
import { useT } from '../../i18n'
import { desktop } from '../../platform/desktop'

/** The server list lives on this Mac and stays usable while disconnected. */
export function useServers(addSize: 'sm' | 'lg' = 'sm') {
  const [state, setState] = useState<ServersSettings>()
  const [pending, setPending] = useState<{ id: string; action: 'select' | 'remove' }>()
  const [error, setError] = useState<string>()
  const [editing, setEditing] = useState<ServerSettings | 'new'>()
  const t = useT().settings.servers

  const reload = useCallback(async () => {
    setError(undefined)
    try {
      setState(await desktop.servers.read())
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [])
  useEffect(() => { void reload() }, [reload])

  const change = async (server: ServerSettings, action: 'select' | 'remove') => {
    const active = state?.active === server.id
    if (pending || (active && action === 'select')) return
    if (action === 'remove') {
      const target = server.managed ? t.thisMac : server.name
      const effect = server.managed ? t.stopManaged : active ? t.disconnect : ''
      if (!confirm([t.removeConfirm(target), server.url, effect].filter(Boolean).join('\n'))) return
    }
    setError(undefined)
    setPending({ id: server.id, action })
    try {
      await desktop.servers[action](server.id)
      await reload()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setPending(undefined)
    }
  }

  const add = (
    <Button size={addSize} variant="primary" icon={<Plus size={16} />} disabled={!state || !!pending} onClick={() => setEditing('new')}>
      {t.add}
    </Button>
  )
  const dialog = editing && state && (
    <ServerDialog server={editing === 'new' ? undefined : editing} active={state.active}
      onSaved={reload} onClose={() => setEditing(undefined)} />
  )
  return { state, pending, error, change, reload, setEditing, add, dialog }
}

export function ServersSection({ manager }: { manager: ReturnType<typeof useServers> }) {
  const m = useT()
  const t = m.settings.servers
  const { state, pending, error, change, reload, setEditing } = manager
  const gateway = useConnection((s) => s.gateway)
  const status = gateway === 'connected' ? t.connected : gateway === 'reconnecting' ? m.shell.connection.reconnecting
    : gateway === 'connecting' ? m.shell.connection.starting : m.shell.connection.stopped
  const ordered = state && [...state.servers.filter((s) => s.id === state.active), ...state.servers.filter((s) => s.id !== state.active)]
  return (
    <>
      {!state && !error && <p role="status" className="text-small text-fg-muted">{m.common.reading}</p>}
      {ordered && !ordered.length && <p className="text-ui text-fg-muted">{t.none}</p>}
      {ordered && ordered.length > 0 && (
        <ul className="management-card divide-y divide-line">
          {ordered.map((server) => {
            const active = server.id === state?.active
            const name = server.managed ? t.thisMac : server.name
            const Icon = server.managed ? Laptop : Server
            const target = `${name} · ${server.url}`
            return (
              <li key={server.id} className="flex min-h-16 items-center gap-3 px-4 py-3">
                <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg', active ? 'bg-ink text-ink-fg' : 'bg-surface text-fg-muted')}>
                  <Icon size={16} aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="truncate text-ui font-semibold" title={name}>{name}</span>
                    {server.managed && <span className="text-small text-fg-muted">{t.managed}</span>}
                  </div>
                  <div className="selectable font-mono text-small wrap-anywhere text-fg-muted">{server.url}</div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <IconButton size="sm" label={t.remove} hint={target} aria-label={`${t.remove} ${target}`} className="hover:text-danger"
                    disabled={!!pending} onClick={() => void change(server, 'remove')}><Trash2 size={14} /></IconButton>
                  {!server.managed && (
                    <IconButton size="sm" label={t.edit} hint={target} aria-label={`${t.edit} ${target}`} disabled={!!pending}
                      onClick={() => setEditing(server)}><Pencil size={14} /></IconButton>
                  )}
                  {active ? (
                    <span role="status" className="relative ml-1 flex min-w-16 items-center justify-center gap-1 text-small font-medium text-ink">
                      {gateway === 'connected' && <Check size={14} aria-hidden />}
                      <span className="sr-only">{t.inUse} </span>{status}
                    </span>
                  ) : (
                    <Button size="sm" className="ml-1 min-w-16" disabled={!!pending} aria-label={`${t.use} ${target}`}
                      loading={pending?.id === server.id && pending.action === 'select'} onClick={() => void change(server, 'select')}>
                      {t.use}
                    </Button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {error && (
        <div role="alert" className="flex items-center gap-2 text-small wrap-anywhere text-danger">
          {error}
          {!state && <Button size="sm" onClick={() => void reload()}>{m.common.retry}</Button>}
        </div>
      )}
    </>
  )
}

/** Blank secrets retain the stored values. Clearing the Access ID removes
 * the Access pair. The gateway token is never read back into the form. */
function ServerDialog({ server, active, onSaved, onClose }: {
  server?: ServerSettings; active: string; onSaved(): Promise<void>; onClose(): void
}) {
  const m = useT()
  const t = m.settings.servers
  const [name, setName] = useState(server?.name ?? '')
  const [url, setUrl] = useState(server?.url ?? '')
  const [token, setToken] = useState('')
  const [accessClientId, setAccessClientId] = useState(server?.accessClientId ?? '')
  const [accessClientSecret, setAccessClientSecret] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const clientId = accessClientId.trim()
  const secret = accessClientSecret.trim()
  const keepsAccess = server?.hasAccessSecret && clientId === server.accessClientId
  const needsSecret = !!clientId && !secret && !keepsAccess
  const needsId = !!secret && !clientId
  const dirty = name !== (server?.name ?? '') || url !== (server?.url ?? '') ||
    !!token || !!accessClientSecret || accessClientId !== (server?.accessClientId ?? '')
  const disabled = saving || !dirty || !url.trim() || (!token.trim() && !server?.hasToken) || needsId || needsSecret

  const save = async () => {
    if (disabled) return
    setSaving(true)
    setError(undefined)
    try {
      await desktop.servers.save({ id: server?.id, name, url, token, accessClientId, accessClientSecret })
      await onSaved()
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }
  const close = () => {
    if (!saving && (!dirty || confirm(t.discard))) onClose()
  }

  return (
    <Dialog title={server ? t.editTitle : t.addTitle} closeLabel={m.common.close} onClose={close}
      footer={
        <>
          <Button size="lg" disabled={saving} onClick={close}>{m.common.cancel}</Button>
          <Button size="lg" variant="primary" loading={saving} disabled={disabled} onClick={() => void save()}>
            {server ? m.common.save : !active ? t.saveAndConnect : t.add}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3" onChange={() => setError(undefined)}>
        <Field label={t.url} hint={t.urlHint}>
          <Input size="lg" value={url} placeholder="wss://ollupi.example.com" spellCheck={false} autoCapitalize="none"
            required disabled={saving} onChange={(e) => setUrl(e.target.value)} />
        </Field>
        <Field label={t.token} hint={server?.hasToken ? undefined : t.tokenHint}>
          <Input type="password" size="lg" value={token} required={!server?.hasToken}
            placeholder={server?.hasToken ? t.kept : '<secret>.<profile>'}
            autoComplete="off" disabled={saving} onChange={(e) => setToken(e.target.value)} />
        </Field>
        <Field label={t.name}>
          <Input size="lg" value={name} placeholder={t.nameHint} maxLength={120} disabled={saving} onChange={(e) => setName(e.target.value)} />
        </Field>
        <details className="group/access" open={!!server?.accessClientId}>
          <summary tabIndex={0} className="flex min-h-8 cursor-pointer list-none items-center gap-2 rounded-lg text-ui font-medium hover:bg-hover focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none">
            <ChevronRight size={14} aria-hidden className="group-open/access:rotate-90" />
            Cloudflare Access
            <span className="ml-auto text-small font-normal text-fg-muted">{clientId && !needsSecret ? t.configured : t.optional}</span>
          </summary>
          <div className="mt-2 flex flex-col gap-3">
            <p className="text-small text-fg-muted">{t.accessHint}</p>
            <Field label={t.accessId}>
              <Input size="lg" value={accessClientId} placeholder="…….access" spellCheck={false} autoComplete="off"
                disabled={saving} onChange={(e) => setAccessClientId(e.target.value)} />
            </Field>
            <Field label={t.accessSecret}>
              <Input type="password" size="lg" value={accessClientSecret} placeholder={keepsAccess ? t.kept : undefined}
                autoComplete="off" disabled={saving} onChange={(e) => setAccessClientSecret(e.target.value)} />
            </Field>
          </div>
        </details>
        {(needsSecret || needsId) && <p role="status" className="text-small text-fg-muted">{t.completeAccess}</p>}
        {server?.hasAccessSecret && !clientId && <p role="status" className="text-small text-warning">{t.clearAccess}</p>}
        {server?.hasToken && server.url !== url.trim() && !token.trim() && <p role="status" className="text-small text-warning">{t.reuse}</p>}
        <div className="flex flex-col gap-1 text-small text-fg-muted">
          <p>{t.encrypted}</p>
          <div className="flex flex-wrap gap-x-3">
            <a className="underline underline-offset-2 hover:text-fg" href={t.guideBase + 'access'} target="_blank" rel="noreferrer">{t.lanGuide}</a>
            <a className="underline underline-offset-2 hover:text-fg" href={t.guideBase + 'cloudflare-tunnel'} target="_blank" rel="noreferrer">{t.tunnelGuide}</a>
          </div>
        </div>
        {error && <p role="alert" className="text-small wrap-anywhere text-danger">{error}</p>}
      </div>
    </Dialog>
  )
}

/** Before the first connection, replace the picker with the editor so
 * Escape and keyboard focus belong to only one dialog at a time. */
export function ServersDialog({ onClose }: { onClose(): void }) {
  const m = useT()
  const t = m.settings.servers
  const manager = useServers('lg')
  return manager.dialog ?? (
    <Dialog wide title={t.pickerTitle} description={t.pickerDescription} closeLabel={m.common.close} onClose={onClose}
      footer={<><Button size="lg" onClick={onClose}>{m.common.close}</Button>{manager.add}</>}>
      <ServersSection manager={manager} />
    </Dialog>
  )
}
