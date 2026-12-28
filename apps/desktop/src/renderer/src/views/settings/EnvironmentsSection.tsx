// Settings → Environments: where conversations can run. Each environment is
// a sandbox of one of the providers the server offers, its own machine
// among them (a Cloudflare sandbox when it was started with one). ollupi
// keeps the list and sends each change; the page only asks it to add,
// rename or delete one. A conversation keeps the environment it was started
// in and a workspace is a folder of one, so the user's first environment and
// any environment in use stay: ollupi refuses to remove them.

import type { EnvironmentRow } from '@ollupi/protocol'
import { Button, Input } from '@ollupi/ui'
import { Box, ChevronRight, Cloud, Monitor, Trash2 } from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import {
  defaultEnvironment,
  deleteEnvironment,
  knownUsedEnvironments,
  listedEnvironments,
  providerName,
  renameEnvironment,
  useEnvironments,
} from '../../domains/environments'
import { useArchivedThreads, useThreads } from '../../domains/threads'
import { useWorkspaces } from '../../domains/workspaces'
import { useConnection } from '../../gateway/connection'
import { useT } from '../../i18n'
import { activeServerIsManaged, desktop } from '../../platform/desktop'
import { SandboxServices, type SandboxRootChange } from './SandboxServices'

export function EnvironmentsSection({ adding, onAdded }: { adding: boolean; onAdded(): void }) {
  const m = useT()
  const t = m.conversation.environments
  const list = useEnvironments((s) => s.list)
  const providers = useEnvironments((s) => s.providers)
  const first = defaultEnvironment(list)
  const environments = listedEnvironments(list, providers)
  const [managed, setManaged] = useState(false)
  const [rootChange, setRootChange] = useState<SandboxRootChange>()
  const online = useConnection((s) => s.gateway === 'connected')
  const workspaces = useWorkspaces((s) => s.list)
  const threads = useThreads((s) => s.list)
  const archived = useArchivedThreads((s) => s.list)
  const used = useMemo(() => knownUsedEnvironments(workspaces, archived ? [...threads, ...archived] : threads), [workspaces, threads, archived])

  useEffect(() => {
    let live = true
    void activeServerIsManaged().then((value) => {
      if (live) setManaged(value)
    }).catch(() => {
      if (live) setManaged(false)
    })
    return () => { live = false }
  }, [providers])

  return (
    <div className="flex flex-col gap-3">
      {!online && <p role="status" className="text-small text-fg-muted">{m.shell.connection.reconnecting}</p>}
      <div id="add-environment" hidden={!adding}>
        {adding && <SandboxServices providers={providers} rootChange={rootChange} onAdded={onAdded} />}
      </div>
      {environments.length ? (
        <ul className="management-card divide-y divide-line">
          {environments.map((environment) => (
            <Row key={environment.id} environment={environment} first={environment.id === first?.id}
              used={used.has(environment.id)} online={online} managed={managed} onRootSaved={setRootChange} />
          ))}
        </ul>
      ) : online && <p className="text-ui text-fg-muted">{t.empty}</p>}
    </div>
  )
}

function Row({ environment, first, used, online, managed, onRootSaved }: {
  environment: EnvironmentRow; first: boolean; used: boolean; online: boolean; managed: boolean; onRootSaved(change: SandboxRootChange): void
}) {
  const t = useT().conversation.environments
  const providers = useEnvironments((s) => s.providers)
  const nameId = useId()
  const shown = environment.name
  const [name, setName] = useState(shown)
  // A rename lands through environment/changed, as does one made elsewhere.
  useEffect(() => setName(shown), [shown])
  const provider = providerName(environment.provider, providers)
  const connection = providers.find((p) => p.id === environment.provider)
  const Icon = environment.provider === 'mac' ? Monitor : environment.provider === 'cloudflare' ? Cloud : Box
  const [pending, setPending] = useState(false)
  const editableRoot = managed && connection?.endpoint &&
    (environment.provider === 'mac' || environment.provider === 'cloudflare') ? environment.provider : undefined

  const rename = async () => {
    const next = name.trim()
    if (pending || !online || !next || next === shown) {
      setName(shown)
      return
    }
    setPending(true)
    // A refused rename leaves the old name, which the input then shows again.
    if (!(await renameEnvironment(environment.id, next))) setName(shown)
    setPending(false)
  }

  const remove = async () => {
    if (first || used || pending || !online || !confirm(t.removeConfirm(shown))) return
    setPending(true)
    await deleteEnvironment(environment.id)
    setPending(false)
  }

  return (
    <li>
      <details className="group/env">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-xl px-4 py-2 hover:bg-hover focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none [&::-webkit-details-marker]:hidden">
          <Icon size={16} className="shrink-0 text-fg-muted" aria-hidden />
          <span title={shown} className="min-w-0 truncate text-ui font-medium">{shown}</span>
          {(first || used) && <span className="shrink-0 text-small text-fg-muted">{first ? t.defaultEnvironment : t.inUse}</span>}
          <span title={provider} className="ml-auto max-w-[38%] truncate text-small text-fg-muted">{provider}</span>
          <ChevronRight size={14} className="shrink-0 text-fg-muted motion-safe:transition-transform group-open/env:rotate-90" aria-hidden />
        </summary>
        <div className="flex flex-col gap-3 pr-4 pb-4 pl-10">
          <dl className="selectable grid grid-cols-[fit-content(36%)_minmax(0,1fr)] items-baseline gap-x-3 gap-y-2 text-small">
            <dt className="text-fg-muted"><label htmlFor={nameId}>{t.environmentName}</label></dt>
            <dd>
              <Input id={nameId} value={name} title={shown} readOnly={pending || !online}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => void rename()}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return
                  if (e.key === 'Enter') e.currentTarget.blur()
                  if (e.key === 'Escape') setName(shown)
                }}
              />
            </dd>
            <dt className="text-fg-muted">ID</dt>
            <dd className="font-mono wrap-anywhere">{environment.id}</dd>
            {connection?.endpoint && (
              <>
                <dt className="text-fg-muted">{t.endpoint}</dt>
                <dd className="font-mono wrap-anywhere">{connection.endpoint}</dd>
                <dt className="text-fg-muted">Token</dt>
                <dd>{connection.tokenConfigured ? t.tokenConfigured : t.unconfigured}</dd>
              </>
            )}
            {(connection?.rootPath || editableRoot) && (
              <>
                <dt className="text-fg-muted">{t.sandboxBaseDirectory}</dt>
                <dd>
                  {editableRoot
                    ? <SandboxRootEditor key={editableRoot + ':' + connection?.endpoint}
                        provider={editableRoot} activeRoot={connection?.rootPath} onRootSaved={onRootSaved} />
                    : <span className="break-all font-mono">{connection?.rootPath}</span>}
                </dd>
              </>
            )}
          </dl>
          {!connection && <p className="text-small text-fg-subtle">{t.unavailableProvider}</p>}
          <div className="flex items-center border-t border-line pt-2">
            {first || used ? (
              <p className="text-small text-fg-muted">{first ? t.firstStays : t.usedHint}</p>
            ) : (
              <Button size="sm" variant="ghost" className="ml-auto hover:text-danger" aria-label={`${t.remove} ${shown}`}
                disabled={!online || pending} icon={<Trash2 size={14} aria-hidden />} onClick={() => void remove()}>{t.remove}</Button>
            )}
          </div>
        </div>
      </details>
    </li>
  )
}

type EditableProvider = SandboxRootChange['provider']

async function currentRootSettings(provider: EditableProvider) {
  if (!(await activeServerIsManaged())) return
  return provider === 'mac' ? desktop.local.macSandbox() : desktop.local.cloudflare()
}

function SandboxRootEditor({ provider, activeRoot, onRootSaved }: {
  provider: EditableProvider; activeRoot?: string; onRootSaved(change: SandboxRootChange): void
}) {
  const m = useT()
  const t = m.conversation.environments
  const [original, setOriginal] = useState<{ url: string; rootPath: string }>()
  const [rootPath, setRootPath] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [savedMacRoot, setSavedMacRoot] = useState<string>()
  const isMac = provider === 'mac'

  const start = async () => {
    setPending(true)
    setError('')
    try {
      const current = await currentRootSettings(provider)
      if (!current?.url || !isMac && !current.hasToken) throw new Error(t.unavailableProvider)
      setOriginal(current)
      setRootPath(current.rootPath)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setPending(false)
    }
  }

  const choose = async () => {
    setPending(true)
    setError('')
    try {
      const path = await desktop.local.chooseMacSandboxRoot()
      if (path !== null) setRootPath(path)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setPending(false)
    }
  }

  const save = async () => {
    if (!original || pending || rootPath.trim() === original.rootPath) return
    setPending(true)
    setError('')
    try {
      const current = await currentRootSettings(provider)
      if (!current?.url || !isMac && !current.hasToken) throw new Error(t.unavailableProvider)
      if (current.url !== original.url || current.rootPath !== original.rootPath) {
        throw new Error(t.sandboxRootChanged)
      }
      if (isMac) {
        const saved = await desktop.local.saveMacSandbox({ url: current.url, rootPath })
        setSavedMacRoot(saved.rootPath)
        onRootSaved({ provider, rootPath: saved.rootPath })
      } else {
        await desktop.local.saveCloudflare({ url: current.url, rootPath, token: '' })
        const saved = await desktop.local.cloudflare()
        if (saved) onRootSaved({ provider, rootPath: saved.rootPath })
      }
      setOriginal(undefined)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        {activeRoot && <span className="break-all font-mono">{activeRoot}</span>}
        {!original && <Button type="button" size="sm" variant="ghost" disabled={pending}
          onClick={() => void start()}>{t.editSandboxRoot}</Button>}
      </div>
      {original && (
        <form className="flex flex-col gap-2" onSubmit={(event) => { event.preventDefault(); void save() }}>
          <div className="flex flex-wrap items-center gap-2">
            <Input aria-label={t.sandboxBaseDirectory} className="min-w-0 flex-1" value={rootPath}
              disabled={pending} onChange={(event) => setRootPath(event.target.value)} />
            {isMac && <Button type="button" size="sm" variant="ghost" disabled={pending}
              onClick={() => void choose()}>{t.chooseMacSandboxRoot}</Button>}
          </div>
          <p className="text-small text-fg-subtle">{t.sharedSandboxRoot}</p>
          <p className="text-small text-fg-subtle">{isMac ? t.macSandboxRootHint : t.cloudflareSandboxRootHint}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" size="sm" disabled={pending || rootPath.trim() === original.rootPath}>
              {isMac ? t.saveMacSandbox : t.saveCloudflare}
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={pending}
              onClick={() => { setOriginal(undefined); setError('') }}>{m.common.cancel}</Button>
          </div>
        </form>
      )}
      {savedMacRoot && savedMacRoot !== activeRoot && <p role="status" className="text-small text-fg-subtle">
        {t.macSandboxSaved} <span className="break-all font-mono">{savedMacRoot}</span>
      </p>}
      {error && <p role="alert" className="text-small wrap-anywhere text-danger">{error}</p>}
    </div>
  )
}
