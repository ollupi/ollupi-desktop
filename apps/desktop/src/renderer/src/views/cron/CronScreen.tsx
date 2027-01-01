// Every thread's scheduled tasks in one place, by workspace. A task sends
// its prompt to its thread on its schedule, like a message from the user
// (queued if the thread is busy). ollupi skips a run while the thread's
// workspace is archived; a subagent thread has no tasks.

import { Page } from '../common/Page'
import { cronSpec, onceAt, scheduleOf } from '@ollupi/core'
import type { CronJobRow, WorkspaceRow } from '@ollupi/protocol'
import { Button, ClampText, Dialog, EmptyState, Field, IconButton, Input, ListSkeleton, Select, Switch, Textarea } from '@ollupi/ui'
import { Archive, MessageSquare, Pause, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { openThread } from '../../domains/conversation'
import { createJob, deleteJob, setPaused, useCron } from '../../domains/cron'
import { go } from '../../domains/navigation'
import { useThreads } from '../../domains/threads'
import { activeWorkspaces, useWorkspaces } from '../../domains/workspaces'
import { useConnection } from '../../gateway/connection'
import { useLocale, useT } from '../../i18n'
import { clock, describeSchedule, fullTime, monthDay, relativeTime, threadTitle, workspaceCaption } from '../../i18n/format'
import { useFound } from '../common/found'
import { defaultChoice, onceTime, SchedulePicker, type Choice } from './SchedulePicker'
import { Wolf } from '../common/wolf/Wolf'

/** The list shown: every task, or one workspace's (a scratch one's holds
 * those of conversations started in no project). */
const ALL = 'all'

const placeOf = (job: { workspaceId?: string }): string => job.workspaceId ?? ''

export function CronScreen({ found }: { found?: string }) {
  const m = useT()
  const online = useConnection((s) => s.gateway === 'connected')
  const jobs = useCron((s) => s.jobs)
  useFound(found, !!jobs)
  const workspaces = useWorkspaces((s) => s.list)
  const [selected, setPlace] = useState(ALL)
  const place = jobs?.length && workspaces.some((w) => w.id === selected) ? selected : ALL
  const [creating, setCreating] = useState(false)

  const counts = new Map<string, number>()
  for (const job of jobs ?? []) {
    const id = placeOf(job)
    counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  const places = [
    { id: ALL, label: m.cron.all, detail: jobs?.length },
    ...[...workspaces.filter((w) => w.kind === 'scratch'), ...workspaces.filter((w) => w.kind !== 'scratch')].map((w) => ({ id: w.id, label: workspaceCaption(m, w), detail: counts.get(w.id) })),
  ]
  const shown = (jobs ?? []).filter((j) => place === ALL || placeOf(j) === place).sort(byNextRun)
  // A task sends to an existing thread of an active workspace. Without one
  // there is nothing to schedule, and the form would be a page of fields that
  // cannot be filled in: the page offers a conversation instead.
  const threads = useThreads((s) => s.list)
  const active = activeWorkspaces(workspaces)
  const canCreate = threads.some((t) => !t.parentThreadId && active.some((w) => w.id === t.workspaceId))

  return (
    <Page
      title={m.cron.title}
      actions={canCreate && (
        <Button variant="primary" disabled={!online} icon={<Plus size={14} />} onClick={() => setCreating(true)}>
          {m.cron.newTask}
        </Button>
      )}
    >
      {!online && <p role="status" className="text-small text-fg-muted">{m.shell.connection.reconnecting}</p>}
      {!!jobs?.length && (
        <label className="flex items-center gap-3 text-ui font-medium text-fg-muted">
          {m.cron.scope}
          <Select aria-label={m.cron.scope} className="w-auto min-w-0 max-w-full" value={place} onChange={(e) => setPlace(e.target.value)}>
            {places.filter((p) => p.id === ALL || p.id === place || p.detail).map((p) => (
              <option key={p.id} value={p.id}>{p.label} · {p.detail ?? 0}</option>
            ))}
          </Select>
        </label>
      )}
      {!jobs ? (
        <div role="status" aria-label={m.cron.loading}>
          <ListSkeleton rows={3} row="h-16 rounded-xl" />
        </div>
      ) : shown.length === 0 ? (
        jobs.length > 0 ? (
          <EmptyState icon={<Wolf pose="sit" className="size-16" />} title={m.cron.emptyHere}>
            {m.cron.emptyHereHint}
          </EmptyState>
        ) : (
          <EmptyState
            icon={<Wolf pose="rest" className="size-16" />}
            title={m.cron.empty}
            action={
              canCreate ? undefined : (
                <Button size="sm" onClick={() => go({ kind: 'draft', workspaceId: undefined })}>
                  {m.cron.startOne}
                </Button>
              )
            }
          >
            {canCreate ? m.cron.emptyHint : m.cron.noThreads}
          </EmptyState>
        )
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {shown.map((j) => (
            <Job key={j.id} job={j} online={online} workspace={workspaces.find((w) => w.id === j.workspaceId)} showWorkspace={place === ALL} />
          ))}
        </ul>
      )}
      {canCreate && <NewJob place={place} workspaces={workspaces} open={creating} onClose={() => setCreating(false)} onCreated={(id) => {
        if (place !== ALL && place !== id) setPlace(ALL)
        setCreating(false)
      }} />}
    </Page>
  )
}

/** Soonest first; paused tasks, which have no next run, last. */
function byNextRun(a: CronJobRow, b: CronJobRow): number {
  if (a.paused !== b.paused) return a.paused ? 1 : -1
  return Date.parse(a.nextRunAt) - Date.parse(b.nextRunAt)
}

function NextSend({ job }: { job: CronJobRow }) {
  const m = useT().cron
  const locale = useLocale((s) => s.locale)
  const at = new Date(job.nextRunAt)
  if (Number.isNaN(at.getTime())) return <span>—</span>
  const today = new Date()
  const tomorrow = new Date(today)
  tomorrow.setDate(today.getDate() + 1)
  const day = at.toDateString() === today.toDateString() ? m.today
    : at.toDateString() === tomorrow.toDateString() ? m.tomorrow
    : at.toLocaleDateString(locale, { month: 'short', day: 'numeric', year: at.getFullYear() === today.getFullYear() ? undefined : 'numeric' })
  return (
    <time dateTime={job.nextRunAt} title={fullTime(locale, job.nextRunAt)} className="flex flex-col items-start gap-1 tabular-nums">
      <span className="sr-only">{m.next} </span>
      <span className="text-display text-ink">{clock(at.getHours(), at.getMinutes())}</span>
      <span>{day}</span>
    </time>
  )
}

function Job({ job, workspace, showWorkspace, online }: { job: CronJobRow; workspace: WorkspaceRow | undefined; showWorkspace: boolean; online: boolean }) {
  const m = useT()
  const locale = useLocale((s) => s.locale)
  const archived = workspace?.archivedAt ? m.cron.archived : job.threadArchived ? m.cron.threadArchived : undefined
  const schedule = scheduleOf(job.spec)
  const once = job.times === 1 && schedule?.every === 'year'
  const thread = threadTitle(m, { title: job.threadTitle })
  const quiet = job.paused || !!archived
  return (
    <li
      data-found-id={job.id}
      className={`group flex flex-col justify-between gap-3 rounded-3xl bg-surface px-4.5 py-4 transition-opacity ${quiet ? 'opacity-70' : ''}`}
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col items-start gap-0.5 text-small text-fg-muted">
            {quiet ? (
              <>
                <span className="flex h-7 items-center">{job.paused ? <Pause size={17} aria-hidden /> : <Archive size={17} aria-hidden />}</span>
                <span>{job.paused ? m.cron.paused : m.cron.onHold}</span>
              </>
            ) : <NextSend job={job} />}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <IconButton
              disabled={!online}
              className="opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 hover:text-danger focus-visible:text-danger"
              label={`${m.cron.delete} · ${job.name}`}
              size="sm"
              onClick={() => {
                if (confirm(m.cron.deleteConfirm(job.name))) void deleteJob(job)
              }}
            >
              <Trash2 size={14} />
            </IconButton>
            <Switch disabled={!online} label={`${job.paused ? m.cron.resume : m.cron.pause} · ${job.name}`} checked={!job.paused} onChange={(on) => void setPaused(job, !on)} />
          </div>
        </div>

        <div className="mt-3 flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <span className="selectable text-title wrap-anywhere text-fg">{job.name}</span>
          {schedule ? (
            <span className="text-small text-fg-muted tabular-nums" title={job.spec}>
              {once ? m.cron.describe.once(monthDay(locale, schedule.month, schedule.date), clock(schedule.hour, schedule.minute)) : describeSchedule(m, locale, schedule)}
            </span>
          ) : (
            <code className="selectable font-mono text-small text-fg-muted wrap-anywhere">{job.spec}</code>
          )}
        </div>
        {archived && <p className="mt-1 text-small font-medium text-fg">{archived}</p>}
        <ClampText text={job.prompt} lines={2} more={m.common.showAll} less={m.common.showLess} className="mt-1.5 text-ui text-fg-muted" />
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-fg-subtle">
        <button type="button" title={thread} className="inline-flex min-w-0 items-center gap-1 rounded-sm text-ink hover:underline focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none" onClick={() => void openThread(job.threadId)}>
          <MessageSquare size={13} className="shrink-0" aria-hidden />
          <span className="sr-only">{m.cron.inThread} </span>
          <span className="truncate">{thread}</span>
        </button>
        {showWorkspace && workspace && <span className="min-w-0 truncate" title={workspaceCaption(m, workspace)}>{workspaceCaption(m, workspace)}</span>}
        {job.lastRunAt ? (
          <time dateTime={job.lastRunAt} title={fullTime(locale, job.lastRunAt)}>{m.cron.lastRun(relativeTime(m, locale, job.lastRunAt))}</time>
        ) : <span>{m.cron.neverRun}</span>}
        {!once && job.times != null && <span className="tabular-nums">{job.runs > 0 ? m.cron.runs(job.runs, job.times) : m.cron.timesTotal(job.times)}</span>}
      </div>
    </li>
  )
}

/** A new task goes to an existing top-level thread of an active workspace:
 * ollupi skips runs in archived workspaces. The workspace is picked first, starting from the
 * selected workspace, then one of its threads; those offered are the ones
 * the sidebar loaded. */
function NewJob({ place, workspaces, open, onClose, onCreated }: { place: string; workspaces: WorkspaceRow[]; open: boolean; onClose(): void; onCreated(workspaceId: string): void }) {
  const m = useT()
  const threads = useThreads((s) => s.list)
  const active = activeWorkspaces(workspaces)
  const eligible = threads.filter((t) => !t.parentThreadId && active.some((w) => w.id === t.workspaceId))
  const spaces = active.map((w) => ({ id: w.id, name: workspaceCaption(m, w) })).filter((s) => eligible.some((t) => placeOf(t) === s.id))
  // A workspace picked here holds until the workspace filter changes.
  const [picked, setPicked] = useState({ place, space: place })
  const space = spaces.find((s) => s.id === (picked.place === place ? picked.space : place)) ?? spaces[0]
  const options = eligible.filter((t) => placeOf(t) === space?.id)
  const [threadId, setThreadId] = useState('')
  const [name, setName] = useState('')
  const [choice, setChoice] = useState<Choice>(defaultChoice)
  const [times, setTimes] = useState('')
  const [prompt, setPrompt] = useState('')
  const [saving, setSaving] = useState(false)
  const target = options.find((t) => t.id === threadId) ?? options[0]
  const count = times.trim() ? Number(times) : undefined
  const ready =
    target &&
    name.trim() &&
    prompt.trim() &&
    (choice.every === 'once' ? onceTime(choice) > new Date() : count === undefined || (Number.isInteger(count) && count >= 1))

  const create = async () => {
    if (!target) return
    setSaving(true)
    const [spec, runs] = choice.every === 'once' ? [cronSpec(onceAt(onceTime(choice))), 1] : [cronSpec(choice), count]
    if (await createJob(target.id, name.trim(), spec, prompt.trim(), runs)) {
      setName('')
      setChoice(defaultChoice)
      setTimes('')
      setPrompt('')
      onCreated(target.workspaceId)
    }
    setSaving(false)
  }

  if (!open) return null
  return (
    <Dialog
      wide
      title={m.cron.newTask}
      closeLabel={m.common.close}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{m.common.cancel}</Button>
          <Button variant="primary" disabled={!ready} loading={saving} onClick={() => void create()}>
            {m.cron.create}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {spaces.length === 0 ? (
          <p className="text-small text-fg-subtle">{m.cron.noThreads}</p>
        ) : (
          <>
            <Field label={m.cron.name} hint={m.cron.nameHint}>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={m.cron.nameExample} />
            </Field>
            <Field label={m.cron.message}>
              <Textarea rows={2} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder={m.cron.messagePlaceholder} />
            </Field>
            <div className="grid grid-cols-2 items-start gap-4">
              <Field label={m.cron.workspace} hint={m.cron.workspaceHint}>
                <Select value={space?.id} onChange={(e) => setPicked({ place, space: e.target.value })}>
                  {spaces.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={m.cron.thread} hint={m.cron.threadHint}>
                <Select value={target?.id} onChange={(e) => setThreadId(e.target.value)}>
                  {options.map((t) => (
                    <option key={t.id} value={t.id}>
                      {threadTitle(m, t)}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_10rem] items-start gap-4">
              <Field label={m.cron.schedule} hint={m.cron.scheduleHint}>
                <SchedulePicker value={choice} onChange={setChoice} />
              </Field>
              {choice.every !== 'once' && (
                <Field label={m.cron.times} hint={m.cron.timesHint}>
                  <Input type="number" min={1} step={1} className="w-32 tabular-nums" value={times} onChange={(e) => setTimes(e.target.value)} placeholder={m.cron.timesPlaceholder} />
                </Field>
              )}
            </div>
          </>
        )}
      </div>
    </Dialog>
  )
}
