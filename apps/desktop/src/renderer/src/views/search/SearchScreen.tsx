// Search: one query, and what ollupi found grouped by kind. A conversation
// opens; a message opens its conversation at it; a task or a memory opens
// the screen that lists it.

import { GatewayLimits, type CronJobRow, type MemoryRow, type MessageHit, type ThreadRow } from '@ollupi/protocol'
import { Badge, Button, cn, EmptyState, IconButton, Select, Spinner, Tabs } from '@ollupi/ui'
import { Bot, Brain, CalendarClock, MessageSquare, Search, User, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { openThread, openThreadAt } from '../../domains/conversation'
import { kindLabel, placeKey, placeOf } from '../../domains/memory'
import { go } from '../../domains/navigation'
import { queryTerms, shownResult, useSearch, useSearchScreen } from '../../domains/search'
import { activeWorkspaces, useWorkspaces } from '../../domains/workspaces'
import { useLocale, useT, type Messages } from '../../i18n'
import { fullTime, relativeTime, threadTitle, workspaceCaption, workspaceName } from '../../i18n/format'
import { useConnection } from '../../gateway/connection'
import { PageHeader } from '../common/Page'
import { Highlight } from './Highlight'
import { Wolf } from '../common/wolf/Wolf'

type Filter = 'all' | keyof Messages['search']['groups']

export function SearchScreen() {
  const m = useT()
  const t = m.search
  const { query, workspaceId } = useSearchScreen()
  const list = useWorkspaces((s) => s.list)
  const workspaces = activeWorkspaces(list)
  const connected = useConnection((s) => s.gateway === 'connected')
  const [attempt, setAttempt] = useState(0)
  const [filter, setFilter] = useState<Filter>('all')
  const missingScope = workspaceId && !workspaces.some((w) => w.id === workspaceId)
  const state = useSearch(connected ? query : '', workspaceId, attempt)
  const result = shownResult(state)
  const terms = queryTerms(query)
  const input = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLDivElement>(null)
  useEffect(() => input.current?.select(), [])
  useEffect(() => { results.current?.scrollTo(0, 0) }, [query, workspaceId, filter])

  const counts = {
    threads: result?.threads?.length ?? 0,
    messages: result?.messages?.length ?? 0,
    tasks: result?.cronJobs?.length ?? 0,
    memories: result?.memories?.length ?? 0,
  }
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0)
  const kinds = (Object.keys(counts) as (keyof typeof counts)[]).filter((id) => counts[id] > 0)
  const selected = filter === 'all' || counts[filter] ? filter : 'all'
  const tabs = [
    { id: 'all' as const, label: t.all, detail: String(total) },
    ...kinds.map((id) => ({ id, label: t.groups[id], detail: String(counts[id]) })),
  ]
  const clear = () => {
    setFilter('all')
    useSearchScreen.setState({ query: '' })
    input.current?.focus()
  }

  return (
    <div className="flex h-full flex-col">
      <PageHeader title={t.title} actions={
        <Select aria-label={t.scope} className="w-auto max-w-48" value={workspaceId} onChange={(e) => {
          setFilter('all')
          useSearchScreen.setState({ workspaceId: e.target.value })
        }}>
          <option value="">{t.everywhere}</option>
          {missingScope && <option value={workspaceId} disabled>{t.unavailable}</option>}
          {workspaces.map((w) => <option key={w.id} value={w.id}>{workspaceCaption(m, w)}</option>)}
        </Select>
      } />
      <div className="mx-auto flex w-full max-w-management flex-col gap-3 px-6 pt-5 pb-4">
        <div className="management-card flex h-10 items-center gap-2 px-3 focus-within:ring-3 focus-within:ring-focus">
          <Search size={16} className="shrink-0 text-fg-muted" aria-hidden />
          <input
            ref={input}
            autoFocus
            value={query}
            aria-label={t.title}
            placeholder={t.placeholder}
            spellCheck={false}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return
              if (event.key === 'Escape' && query) {
                event.preventDefault()
                clear()
              } else if (event.key === 'ArrowDown' && state.status === 'found') {
                event.preventDefault()
                results.current?.querySelector('button')?.focus()
              }
            }}
            onChange={(e) => {
              setFilter('all')
              useSearchScreen.setState({ query: e.target.value })
            }}
            className="min-w-0 flex-1 bg-transparent text-ui text-fg outline-none placeholder:text-fg-muted"
          />
          {state.status === 'searching' && <Spinner size={14} className="shrink-0 text-fg-subtle" />}
          {query && <IconButton label={t.clear} size="sm" onClick={clear}><X size={14} /></IconButton>}
        </div>
        {connected && terms.length > 0 && total > 0 && (
          <div className="-mx-1 overflow-x-auto px-1 py-1 -my-1 whitespace-nowrap [&_button]:px-3">
            <Tabs<Filter> label={t.filter} tabs={tabs} value={selected} onChange={setFilter} />
          </div>
        )}
      </div>
      <div ref={results} className="fade-edges min-h-0 flex-1 overflow-y-auto [scroll-padding-block:12px]" onKeyDown={(event) => {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
        const rows = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('li button'))
        const i = rows.findIndex((row) => row === event.target)
        if (i < 0) return
        event.preventDefault()
        if (i === 0 && event.key === 'ArrowUp') input.current?.focus()
        else rows[i + (event.key === 'ArrowDown' ? 1 : -1)]?.focus()
      }}>
        <div className="mx-auto flex w-full max-w-management flex-col gap-5 px-6 pt-1 pb-16 wrap-anywhere">
          {!connected ? (
            <p role="status" className="text-ui text-fg-muted">{t.offline}</p>
          ) : !terms.length ? (
            <p className="text-small text-fg-muted">{t.hint}</p>
          ) : state.status === 'refused' ? (
            <p role="status" className="text-small text-fg-muted">{state.reason === 'tooLong' ? t.tooLong(GatewayLimits.searchRunes, GatewayLimits.searchTerms) : t.timedOut}</p>
          ) : state.status === 'failed' ? (
            <div className="flex items-center gap-3 text-ui text-fg-muted">
              {t.failed}<Button size="sm" onClick={() => setAttempt((n) => n + 1)}>{m.common.retry}</Button>
            </div>
          ) : state.status === 'found' && !total ? (
            <EmptyState icon={<Wolf pose="sniff" className="size-16" />} title={t.none(query.trim())}>
              {t.refine}
            </EmptyState>
          ) : result && total > 0 && (
            <div className="flex flex-col gap-5" role="tabpanel" id={`panel-${selected}`} aria-labelledby={`tab-${selected}`} aria-busy={state.status === 'searching'}>
              {(selected === 'all' || selected === 'threads') && <Group title={t.groups.threads} items={result.threads}>
                {(x) => <ThreadResult key={x.id} thread={x} terms={terms} />}
              </Group>}
              {(selected === 'all' || selected === 'messages') && <Group title={t.groups.messages} items={result.messages}>
                {(x) => <MessageResult key={x.itemId} hit={x} terms={terms} />}
              </Group>}
              {(selected === 'all' || selected === 'tasks') && <Group title={t.groups.tasks} items={result.cronJobs}>
                {(x) => <TaskResult key={x.id} job={x} terms={terms} />}
              </Group>}
              {(selected === 'all' || selected === 'memories') && <Group title={t.groups.memories} items={result.memories}>
                {(x) => <MemoryResult key={x.id} memory={x} terms={terms} />}
              </Group>}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function Group<T>({ title, items, children }: { title: string; items: T[] | null; children(item: T): ReactNode }) {
  if (!items?.length) return null
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-ui font-semibold text-fg">
        {title}
      </h2>
      <ul className="management-card divide-y divide-line">{items.map(children)}</ul>
    </section>
  )
}

function Row({ icon, onOpen, children, at }: { icon: ReactNode; onOpen(): void; children: ReactNode; at?: string }) {
  const m = useT()
  const locale = useLocale((s) => s.locale)
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors duration-100 ease-standard first:rounded-t-lg last:rounded-b-lg hover:bg-hover',
          'focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none',
        )}
      >
        <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center text-fg-subtle">{icon}</span>
        <span className="flex min-w-0 flex-1 flex-col gap-1 wrap-anywhere">{children}</span>
        {at && <time className="shrink-0 text-small text-fg-subtle tabular-nums" dateTime={at} title={fullTime(locale, at)}>{relativeTime(m, locale, at)}</time>}
      </button>
    </li>
  )
}

function Meta({ children }: { children: ReactNode }) {
  return <span className="flex min-w-0 items-center gap-2 text-small text-fg-muted">{children}</span>
}

function useWorkspaceName(): (id: string | undefined) => string {
  const workspaces = useWorkspaces((s) => s.list)
  const m = useT()
  return (id) => {
    const w = id ? workspaces.find((x) => x.id === id) : undefined
    return w ? workspaceName(m, w) : m.search.noWorkspace
  }
}

function ThreadResult({ thread, terms }: { thread: ThreadRow; terms: string[] }) {
  const m = useT()
  const workspace = useWorkspaceName()
  return (
    <Row at={thread.updatedAt} icon={<MessageSquare size={14} />} onOpen={() => void openThread(thread.id)}>
      <span className="flex items-center gap-2 text-ui font-semibold text-fg">
        <span className="truncate" title={threadTitle(m, thread)}>
          <Highlight text={threadTitle(m, thread)} terms={terms} />
        </span>
        {thread.archivedAt && <Badge>{m.search.archived}</Badge>}
      </span>
      <Meta><span className="truncate">{workspace(thread.workspaceId)}</span></Meta>
    </Row>
  )
}

function MessageResult({ hit, terms }: { hit: MessageHit; terms: string[] }) {
  const m = useT()
  const mine = hit.type === 'userMessage'
  return (
    <Row at={hit.at} icon={mine ? <User size={14} /> : <Bot size={14} />} onOpen={() => void openThreadAt(hit.threadId, hit.itemId, hit.seq)}>
      <span className="line-clamp-2 text-ui break-words text-fg">
        <Highlight text={hit.snippet} terms={terms} />
      </span>
      <Meta>
        <span className="shrink-0">{mine ? m.search.you : m.search.agent}</span>
        <span className="truncate">{m.search.inThread(threadTitle(m, { title: hit.title }))}</span>
      </Meta>
    </Row>
  )
}

function TaskResult({ job, terms }: { job: CronJobRow; terms: string[] }) {
  const m = useT()
  return (
    <Row icon={<CalendarClock size={14} />} onOpen={() => go({ kind: 'cron', found: job.id })}>
      <span className="flex flex-wrap items-center gap-2 text-ui font-semibold text-fg">
        <span><Highlight text={job.name} terms={terms} /></span>
        {job.paused && <Badge>{m.cron.paused}</Badge>}
      </span>
      <span className="line-clamp-1 text-small text-fg-muted">
        <Highlight text={job.prompt} terms={terms} />
      </span>
      <Meta><span className="truncate">{m.search.inThread(threadTitle(m, { title: job.threadTitle }))}</span></Meta>
    </Row>
  )
}

function MemoryResult({ memory, terms }: { memory: MemoryRow; terms: string[] }) {
  const m = useT()
  const workspace = useWorkspaceName()
  return (
    <Row at={memory.updatedAt} icon={<Brain size={14} />} onOpen={() => go({ kind: 'memory', found: { id: memory.id, scope: placeKey(placeOf(memory)) } })}>
      <span className="text-ui font-semibold text-fg"><Highlight text={memory.topic} terms={terms} /></span>
      <span className="line-clamp-2 text-ui text-fg-muted">
        <Highlight text={memory.text} terms={terms} />
      </span>
      <Meta><span>{kindLabel(m, memory.kind)}</span><span className="truncate">{scopeLabel(m, memory, workspace)}</span></Meta>
    </Row>
  )
}

function scopeLabel(m: Messages, memory: MemoryRow, workspace: (id: string | undefined) => string): string {
  if (memory.scope === 'global') return m.memory.screen.global
  return workspace(memory.workspaceId)
}
