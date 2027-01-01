// Long-term memory by scope: global, general (conversations outside any
// workspace) and each workspace. Entries can be corrected (ollupi then
// keeps extraction from rewriting them), moved between their own scope and
// global, or forgotten.

import { GatewayLimits } from '@ollupi/protocol'
import type { MemoryFailure, MemoryRow, MemorySkip, MemoryStatus, WorkspaceRow } from '@ollupi/protocol'
import { Button, ClampText, Details, Dialog, EmptyState, IconButton, ListSkeleton, Tabs, Textarea } from '@ollupi/ui'
import { ArrowRightLeft, Bookmark, Folder, Pencil, RotateCw, Search, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { openThread } from '../../domains/conversation'
import { editMemory, forgetMemory, kindLabel, moveMemory, placeKey, placeOf, readMemory, readMemoryStatus, reviewMemories, type MemoryPlace, type Scopes } from '../../domains/memory'
import { shownResult, useSearch } from '../../domains/search'
import { useSettings } from '../../domains/settings'
import { useThreadRow } from '../../domains/threads'
import { useWorkspaces } from '../../domains/workspaces'
import { useConnection } from '../../gateway/connection'
import { useLocale, useT, type Messages } from '../../i18n'
import { fullTime, relativeTime, threadTitle, workspaceCaption, workspaceName, workspaceSource } from '../../i18n/format'
import { useFound } from '../common/found'
import { NavPage } from '../common/NavPage'
import { MemorySettings } from './MemorySettings'
import { useModels } from '../../domains/models'
import { Wolf } from '../common/wolf/Wolf'

/** The places a memory can be in, as the list names them: global, then
 * what was started in no project (the scratch workspaces), then each
 * workspace. */
function placesOf(m: Messages, workspaces: WorkspaceRow[]): { place: MemoryPlace; label: string }[] {
  const scratch = workspaces.filter((w) => w.kind === 'scratch')
  return [
    { place: { scope: 'global' }, label: m.memory.screen.global },
    ...[...scratch, ...workspaces.filter((w) => w.kind !== 'scratch')].map((w) => ({ place: { scope: 'workspace' as const, workspaceId: w.id }, label: workspaceCaption(m, w) })),
  ]
}

export function MemoryScreen({ found }: { found?: { id: string; scope: string } }) {
  const m = useT()
  const workspaces = useWorkspaces((s) => s.list)
  const learnModel = useSettings((s) => s.settings?.learnModel)
  const served = useModels((s) => s.list)
  const [scope, setScope] = useState(found?.scope ?? 'global')
  const [data, setData] = useState<{ status: MemoryStatus; scopes: Scopes }>()
  const [managing, setManaging] = useState(false)
  const memory = useSettings((s) => s.settings?.memory)
  const [starting, setStarting] = useState(false)
  const enabled = useSettings((s) => !!s.settings?.memory && !!s.settings?.learn)
  const [query, setQuery] = useState('')
  const [searched, setSearched] = useState(0)
  const searchInput = useRef<HTMLInputElement>(null)
  const connected = useConnection((s) => s.gateway === 'connected')
  const search = useSearch(connected ? query : '', scope === 'global' ? '' : scope, searched)
  // A workspace's search also finds global memories; the list keeps this tab's.
  const result = shownResult(search)
  const matches = result && (result.memories ?? []).filter((e) => placeKey(placeOf(e)) === scope)
  const searching = !!query.trim()
  const [loading, setLoading] = useState(true)
  const workspaceIds = workspaces.map((w) => w.id).join('\n')
  const learning = !!learnModel && served.some((x) => x.connection === learnModel)

  // Refresh the list and the current search together on reconnect or manual reload.
  const asked = useRef(0)
  const reload = useCallback(async () => {
    const ask = ++asked.current
    setLoading(true)
    const read = await readMemory(workspaceIds ? workspaceIds.split('\n') : [])
    if (ask !== asked.current) return
    // A failed read has said so; what is shown stays.
    if (read) {
      setData(read)
      setSearched((n) => n + 1)
    }
    setLoading(false)
  }, [workspaceIds])
  useEffect(() => {
    if (connected) void reload()
  }, [reload, connected])

  const remaining = data?.status.pendingReviews ?? 0
  useEffect(() => {
    if (!connected || !remaining || !enabled || !learning) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout>
    const poll = async () => {
      const status = await readMemoryStatus()
      if (cancelled || !status) return
      if (!status.pendingReviews) {
        await reload()
        return
      }
      setData((d) => d && { ...d, status })
      timer = setTimeout(poll, 5000)
    }
    timer = setTimeout(poll, 3000)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [remaining, connected, enabled, learning, reload])

  const review = async () => {
    setStarting(true)
    if (await reviewMemories()) await reload()
    setStarting(false)
  }

  const update = (change: (rows: MemoryRow[]) => MemoryRow[], delta = 0) =>
    setData((d) => d && {
      ...d,
      status: { ...d.status, active: Math.max(0, d.status.active + delta) },
      scopes: new Map([...d.scopes].map(([k, rows]) => [k, change(rows)])),
    })
  const replace = (row: MemoryRow) => {
    update((rows) => rows.map((e) => (e.id === row.id ? row : e)))
    setSearched((n) => n + 1)
  }
  const remove = (id: string) => {
    update((rows) => rows.filter((e) => e.id !== id), -1)
    setSearched((n) => n + 1)
  }
  const moved = (row: MemoryRow) => {
    setSearched((n) => n + 1)
    setData((d) => {
      if (!d) return d
      const to = placeKey(placeOf(row))
      return { ...d, scopes: new Map([...d.scopes].map(([k, rows]) => [k, [...rows.filter((e) => e.id !== row.id), ...(k === to ? [row] : [])]])) }
    })
  }
  const places = placesOf(m, workspaces)
  const workspace = workspaces.find((w) => w.id === scope)
  const placeLabel = (key: string) => places.find((p) => placeKey(p.place) === key)?.label ?? key

  // memory/list returns every status; only active memories are used.
  const activeIn = (key: string) => data?.scopes.get(key)?.filter((e) => e.status === 'active') ?? []
  const retiredIn = (key: string) => data?.scopes.get(key)?.filter((e) => e.status === 'retired') ?? []
  const retired = retiredIn(scope)
  const active = searching ? (matches ?? []) : activeIn(scope)
  // A scope with nothing in it is left out, unless it is the one shown.
  const scopes = places
    .filter((p) => !data || placeKey(p.place) === scope || placeKey(p.place) === 'global' || activeIn(placeKey(p.place)).length > 0 || retiredIn(placeKey(p.place)).length > 0)
    .map((p) => {
      const id = placeKey(p.place)
      const w = workspaces.find((candidate) => candidate.id === id)
      const duplicate = w && workspaces.some((other) => w.id !== other.id && w.name === other.name)
      const Icon = p.place.scope === 'global' ? Bookmark : Folder
      return {
        id,
        label: duplicate ? [workspaceSource(m, w), w.name].filter(Boolean).join(' · ') : w ? workspaceName(m, w) : p.label,
        icon: <Icon size={14} className="shrink-0" aria-hidden />,
        detail: data && String(activeIn(id).length),
      }
    })
  useFound(found?.id, !!data)
  const elsewhere = [...(data?.scopes.keys() ?? [])].some((k) => k !== scope && activeIn(k).length > 0)

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" icon={<SlidersHorizontal size={14} />} onClick={() => setManaging(true)}>
        {m.memory.screen.manage}
      </Button>
      <IconButton label={m.common.reload} disabled={!connected || loading} size="sm" onClick={() => void reload()}>
        <RotateCw size={14} />
      </IconButton>
    </div>
  )

  const body = (
    <>
      {managing && (
        <Dialog title={m.memory.screen.manage} closeLabel={m.common.close} onClose={() => setManaging(false)}>
          <MemorySettings />
        </Dialog>
      )}
      {workspace && <h2 className="truncate text-title" title={workspaceCaption(m, workspace)}>{workspaceCaption(m, workspace)}</h2>}
      <div className="flex items-center gap-3">
        <div className="management-card flex h-9 min-w-0 flex-1 items-center gap-2 px-3 focus-within:ring-3 focus-within:ring-focus">
          <Search size={14} className="shrink-0 text-fg-subtle" />
          <input
            ref={searchInput}
            value={query}
            aria-label={m.memory.screen.search}
            placeholder={m.memory.screen.search}
            spellCheck={false}
            onChange={(e) => setQuery(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-ui text-fg outline-none placeholder:text-fg-muted"
          />
          {query && (
            <IconButton label={m.memory.screen.clear} size="sm" onClick={() => {
              setQuery('')
              searchInput.current?.focus()
            }}>
              <X size={14} />
            </IconButton>
          )}
        </div>
        {data && enabled && learning && (
          <Button disabled={!connected || !!remaining || starting} onClick={() => void review()} title={m.memory.screen.reviewHint}>
            {remaining ? m.memory.screen.reviewing(remaining) : m.memory.screen.review}
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-small text-fg-muted">
        {!connected ? <span role="status">{m.shell.connection.reconnecting}</span> : data && (
          <StatusLine status={data.status} learning={learning} scopeCount={
            searching ? (matches && m.memory.screen.matches(matches.length)) : m.memory.screen.scoped(active.length)
          } />
        )}
        {memory !== undefined && (!enabled || !learning) && (
          <Button variant="ghost" size="sm" onClick={() => setManaging(true)}>
            {!memory ? m.memory.screen.disabled : !enabled ? m.memory.screen.notLearning : m.memory.settings.chooseModel}
          </Button>
        )}
        {enabled && learning && !!data?.status.reviewRetired && <span>{m.memory.screen.retired(data.status.reviewRetired)}</span>}
      </div>
      {!connected && (searching || !data) ? null : searching && search.status === 'refused' ? (
        <p role="status" className="text-small text-fg-muted">
          {search.reason === 'tooLong' ? m.search.tooLong(GatewayLimits.searchRunes, GatewayLimits.searchTerms) : m.search.timedOut}
        </p>
      ) : searching && !matches ? (
        search.status === 'failed' ? <Button onClick={() => setSearched((n) => n + 1)}>{m.common.retry}</Button>
          : <p role="status" className="text-small text-fg-muted">{m.common.reading}</p>
      ) : searching && matches?.length === 0 ? (
        <p className="text-small text-fg-subtle">{m.memory.screen.noMatch}</p>
      ) : loading && !data ? (
        // The list's own shape, so nothing jumps when it arrives.
        <div role="status" aria-label={m.memory.screen.loading}>
          <ListSkeleton rows={3} row="h-16 rounded-xl" />
        </div>
      ) : !data ? (
        <Button onClick={() => void reload()}>{m.common.retry}</Button>
      ) : active.length === 0 ? (
        elsewhere ? (
          <EmptyState icon={<Wolf pose="sit" className="size-16" />} title={m.memory.screen.emptyHere}>
            {m.memory.screen.emptyHereHint}
          </EmptyState>
        ) : (
          <EmptyState icon={<Wolf pose="listen" className="size-16" />} title={m.memory.screen.emptyYet}>
            {m.memory.screen.emptyYetHint}
          </EmptyState>
        )
      ) : (
        <ul className="management-card flex flex-col divide-y divide-line">
          {active.map((e) => (
            <Entry
              key={e.id}
              entry={e}
              origin={e.scope === 'global' ? (e.originWorkspaceId ? placeLabel(e.originWorkspaceId) : m.shell.sidebar.scratch) : undefined}
              onSaved={replace}
              onMoved={moved}
              onForgotten={() => remove(e.id)}
            />
          ))}
        </ul>
      )}
      {!searching && retired.length > 0 && (
        <Details summary={m.memory.screen.history(retired.length)}>
          <ul className="flex flex-col gap-3 py-2">
            {retired.map((entry) => (
              <li key={entry.id} className="flex flex-col items-start gap-1 text-small text-fg-muted">
                <span className="font-medium text-fg">{entry.topic}</span>
                <ClampText text={entry.text} more={m.memory.entry.more} less={m.memory.entry.less} className="text-small" />
                <Button size="sm" variant="ghost" disabled={!connected} onClick={() => void editMemory(entry.id, entry.text).then((row) => row && reload())}>
                  {m.memory.screen.restore}
                </Button>
              </li>
            ))}
          </ul>
        </Details>
      )}
    </>
  )

  return (
    <NavPage
      title={m.memory.screen.title}
      actions={controls}
      nav={<Tabs label={m.memory.screen.scope} orientation="auto" tabs={scopes} value={scope} onChange={setScope} />}
      panel={{ role: 'tabpanel', id: `panel-${scope}`, 'aria-labelledby': `tab-${scope}` }}
    >
      {body}
    </NavPage>
  )
}

/** How many memories there are, and, while learning is on (memory and
 * learning on, and a model to learn with), how it is going. The settings above already say
 * whether it is; while it is off nothing is retried, so its old failures
 * and skips are not news and stay out of sight. A skip too, only while it
 * is recent: an old one is history, not how learning is doing. */
function StatusLine({ status, learning: withModel, scopeCount }: { status: MemoryStatus; learning: boolean; scopeCount?: string }) {
  const m = useT()
  const learn = useSettings((s) => s.settings?.learn)
  const learning = status.enabled && !!learn && withModel
  return (
    <div className="flex min-w-0 flex-col gap-1.5 text-small text-fg-muted">
      <p aria-live="polite" className="flex flex-wrap items-baseline gap-x-3 tabular-nums">
        {scopeCount && <strong className="text-ui font-semibold text-fg">{scopeCount}</strong>}
        <span>{m.memory.status.active(status.active)}</span>
        {learning && status.pendingTurns > 0 && <span>{m.memory.status.pending(status.pendingTurns)}</span>}
      </p>
      {learning && status.lastFailure && <FailureLine failure={status.lastFailure} attempts={status.attempts ?? 0} nextAttempt={status.nextAttempt} />}
      {learning && status.skipped > 0 && skipIsRecent(status) && <SkipLine skipped={status.skipped} skip={status.lastSkip} />}
    </div>
  )
}

/** A skip stays news for a week: after that, learning has either worked
 * since or not run, and saying it every time made the page read as failing. */
const RECENT_SKIP = 7 * 24 * 60 * 60 * 1000

function skipIsRecent(status: MemoryStatus): boolean {
  return !!status.lastSkip && Date.now() - Date.parse(status.lastSkip.at) < RECENT_SKIP
}

/** ollupi's own message, opened under the line that words it. */
function Original({ text }: { text: string }) {
  return <pre className="selectable mt-1 max-h-40 overflow-auto rounded-xl bg-canvas p-3 font-mono text-small wrap-anywhere whitespace-pre-wrap text-fg-muted">{text}</pre>
}

/** The failure ollupi is waiting to retry, as a reminder rather than an
 * alarm: it retries by itself. A failure before any batch was read leaves no
 * retry time: ollupi tries again on its next poll. */
function FailureLine({ failure, attempts, nextAttempt }: { failure: MemoryFailure; attempts: number; nextAttempt?: string | null }) {
  const s = useT().memory.status
  const locale = useLocale((l) => l.locale)
  const reason = s.failure[failure.code]
  const at = nextAttempt && attempts > 0 && Date.parse(nextAttempt) > Date.now() ? nextAttempt : undefined
  const line = at
    ? s.retryAt(reason, new Date(at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false }), attempts)
    : s.retrySoon(reason)
  return (
    <Details summary={line} className="text-warning">
      <Original text={failure.error} />
    </Details>
  )
}

/** Entries given up after repeated failures; skipped counts all of them,
 * skip is the last such batch (absent for skips older than ollupi's record). */
function SkipLine({ skipped, skip }: { skipped: number; skip?: MemorySkip | null }) {
  const m = useT()
  const s = m.memory.status
  const locale = useLocale((l) => l.locale)
  const thread = useThreadRow(skip?.threadId)
  if (!skip || !skip.threadId) return <p>{s.skipped(skipped)}</p>
  // The time says it is history when it is; the exact time waits in the title.
  const when = relativeTime(m, locale, skip.at) || new Date(skip.at).toLocaleDateString(locale)
  return (
    <Details summary={<span title={new Date(skip.at).toLocaleString(locale)}>{s.skippedAt(skipped, when)}</span>}>
      <div className="mt-1 flex flex-col gap-0.5 pl-3 text-fg-subtle">
        <span>
          {s.skipIn}{' '}
          <button type="button" className="rounded-sm text-fg-muted hover:text-fg hover:underline focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none" onClick={() => void openThread(skip.threadId)}>
            {thread ? threadTitle(m, thread) : s.someConversation}
          </button>
        </span>
        <span>{s.skipReason(s.failure[skip.code])}</span>
        <Original text={skip.error} />
      </div>
    </Details>
  )
}

function Entry({
  entry,
  origin,
  onSaved,
  onMoved,
  onForgotten,
}: {
  entry: MemoryRow
  /** For a global memory, the name of the scope it came from. */
  origin: string | undefined
  onSaved(row: MemoryRow): void
  onMoved(row: MemoryRow): void
  onForgotten(): void
}) {
  const m = useT()
  const locale = useLocale((s) => s.locale)
  const online = useConnection((s) => s.gateway === 'connected')
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(entry.text)
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setBusy(true)
    const row = await editMemory(entry.id, text)
    setBusy(false)
    if (row) {
      onSaved(row)
      setEditing(false)
    }
  }

  return (
    <li data-found-id={entry.id} className="flex flex-col gap-1 px-5 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-h-7 min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-title wrap-anywhere text-fg">{entry.topic}</span>
          <span className="rounded-md bg-surface px-2 py-0.5 text-small text-fg-muted">{kindLabel(m, entry.kind)}</span>
        </div>
        {!editing && (
          <div className="flex text-fg-muted">
            <IconButton label={m.common.edit} size="sm" disabled={!online} onClick={() => { setText(entry.text); setEditing(true) }}>
              <Pencil size={14} />
            </IconButton>
            <IconButton
              disabled={!online}
              label={origin === undefined ? m.memory.entry.toGlobal : m.memory.entry.backTo(origin)}
              hint={
                origin === undefined
                  ? m.memory.entry.toGlobalHint
                  : entry.originWorkspaceId
                    ? m.memory.entry.backToWorkspaceHint(origin)
                    : m.memory.entry.backToGeneralHint
              }
              size="sm"
              onClick={() => void moveMemory(entry.id).then((row) => row && onMoved(row))}
            >
              <ArrowRightLeft size={14} />
            </IconButton>
            <IconButton
              disabled={!online}
              className="hover:text-danger focus-visible:text-danger"
              label={m.memory.entry.forget}
              size="sm"
              onClick={() => {
                if (confirm(m.memory.entry.forgetConfirm(entry.topic))) void forgetMemory(entry.id).then((ok) => ok && onForgotten())
              }}
            >
              <Trash2 size={14} />
            </IconButton>
          </div>
        )}
      </div>
      {editing ? (
        <div className="flex flex-col gap-2">
          <Textarea aria-label={entry.topic} rows={2} value={text} onChange={(e) => setText(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
              {m.common.cancel}
            </Button>
            <Button size="sm" variant="primary" disabled={!online} loading={busy} onClick={() => void save()}>
              {m.common.save}
            </Button>
          </div>
        </div>
      ) : (
        <ClampText text={entry.text} more={m.memory.entry.more} less={m.memory.entry.less} className="text-ui leading-6 text-fg-muted" />
      )}
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-fg-subtle">
        {entry.userEdited && <span className="inline-flex items-center gap-1"><Pencil size={12} aria-hidden />{m.memory.entry.editedByYou}</span>}
        {origin !== undefined && <span className="max-w-full truncate" title={origin}>{m.memory.entry.from(origin)}</span>}
        <time dateTime={entry.updatedAt} title={fullTime(locale, entry.updatedAt)}>{relativeTime(m, locale, entry.updatedAt)}</time>
      </div>
    </li>
  )
}

