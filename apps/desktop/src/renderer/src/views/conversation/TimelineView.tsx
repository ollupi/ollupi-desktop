// A timeline as turns: what started each turn, its items, and how it ended.
// Items are drawn by ItemView; a turn reads as core's layoutTurn: the
// person's words, the process (Process) and the answer.

import type { WorkspaceRow } from '@ollupi/protocol'
import { activeTurn, groupByTurn, latestPlan, layoutTurn, queuedTurns, summarizeProcess, turnActive, turnMessages, turnStartedAt, type Timeline, type TurnGroup, type TurnPart } from '@ollupi/core'
import type { ItemRow, TurnRow } from '@ollupi/protocol'
import { Button, Callout, EmptyState } from '@ollupi/ui'
import { CalendarClock, Clock, Play, RotateCcw, Square } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { loadOlder, retryTurn, sendMessage } from '../../domains/conversation'
import { useCron } from '../../domains/cron'
import { focusItem, useNavigation } from '../../domains/navigation'
import { useT } from '../../i18n'
import { duration, usageLine } from '../../i18n/format'
import { markFound } from '../common/found'
import { CopyButton } from '../common/CodeBlock'
import { Attachments } from './items/Attachments'
import { ItemView } from './items/ItemView'
import { ThreadWorkspace } from '../common/FileLink'
import { withLiveProcess, type Activity } from './activity'
import { Process } from './Process'
import { ResultFiles } from './ResultFiles'
import { Wolf } from '../common/wolf/Wolf'
import { MessageTime } from './items/MessageTime'
import { continuationReason } from './continuation'
import { CurrentTimeline } from './CurrentTimeline'

export function TimelineView({ timeline, workspace, activity }: { activity?: Activity; timeline: Timeline; workspace?: WorkspaceRow }) {
  const threadId = timeline.thread.id
  const queued = queuedTurns(timeline)
  // A turn behind the one under way shows as its waiting messages.
  const groups = useMemo(() => {
    const waiting = new Set(queuedTurns(timeline).map((t) => t.id))
    const groups = groupByTurn(timeline).filter((g) => !waiting.has(g.turn.id))
    // turn/changed can arrive before the first item. Mount the same row now
    // so that the incoming message doesn't interrupt a jump already in flight.
    const running = activeTurn(timeline)
    if (running && !groups.some(g => g.turn.id === running.id)) groups.push({ turn: running, items: [] })
    return groups
  }, [timeline])
  // Only the latest message can be taken back to edit; a queued one is later.
  const latest = queued.length ? undefined : timeline.items.findLast((i) => i.type === 'userMessage')?.id
  const actionable = !timeline.thread.archivedAt && !timeline.thread.parentThreadId && !activeTurn(timeline) && !queued.length
    ? timeline.turns.at(-1)?.id
    : undefined
  const jobNames = useJobNames()
  const m = useT()
  useFocusedItem(timeline)

  return (
    <CurrentTimeline.Provider value={timeline}>
    <ThreadWorkspace.Provider value={workspace}>
      <div className="mx-auto flex w-full max-w-thread flex-col gap-6 px-6 pt-8 pb-10">
        {timeline.hasMore && <LoadOlder threadId={threadId} />}
        {groups.length === 0 && queued.length === 0 && (
          <EmptyState icon={<Wolf pose="sit" mood="peek" className="size-16" />} title={m.conversation.timeline.empty}>
            {m.conversation.timeline.emptyHint}
          </EmptyState>
        )}
        {groups.map((g) => (
          <TurnSection activity={g.turn.status === 'inProgress' ? activity : undefined} key={g.turn.id} group={g} startedAt={turnStartedAt(timeline, g.turn)} jobName={jobNames(g.turn)} latest={latest} last={g.turn.id === actionable} />
        ))}
        {queued.map((t) => (
          <QueuedTurn key={t.id} turn={t} messages={turnMessages(timeline, t.id)} jobName={jobNames(t)} />
        ))}
      </div>
    </ThreadWorkspace.Provider>
    </CurrentTimeline.Provider>
  )
}

/** Brings the item a search led to into view, once it is loaded, and marks
 * it for a moment. */
function useFocusedItem(timeline: Timeline): void {
  const focus = useNavigation((s) => s.focus)
  const threadId = timeline.thread.id
  const loaded = !!focus && focus.threadId === threadId && timeline.items.some((i) => i.id === focus.itemId)
  useEffect(() => {
    if (!loaded || !focus) return
    // After the frame that lays the item out.
    const frame = requestAnimationFrame(() => {
      focusItem(undefined)
      markFound(document.querySelector(`[data-item-id="${CSS.escape(focus.itemId)}"]`)?.firstElementChild)
    })
    return () => cancelAnimationFrame(frame)
  }, [loaded, focus])
}

/** Names of the scheduled tasks that started turns: the turn stores only
 * the task's id, and a deleted task has no name left. */
function useJobNames(): (turn: TurnRow) => string | undefined {
  const jobs = useCron((s) => s.jobs)
  const someJob = useT().conversation.timeline.someJob
  return (turn) => (turn.cronJobId ? (jobs?.find((j) => j.id === turn.cronJobId)?.name ?? someJob) : undefined)
}

function LoadOlder({ threadId }: { threadId: string }) {
  const [loading, setLoading] = useState(false)
  const m = useT()
  return (
    <div className="flex justify-center">
      <Button
        size="sm"
        variant="ghost"
        loading={loading}
        onClick={() => {
          setLoading(true)
          void loadOlder(threadId).finally(() => setLoading(false))
        }}
      >
        {m.conversation.timeline.loadOlder}
      </Button>
    </div>
  )
}

function TurnSection({ group, startedAt, jobName, latest, last, activity }: { activity?: Activity; group: TurnGroup; startedAt: string | undefined; jobName: string | undefined; latest: string | undefined; last: boolean }) {
  const { turn, items } = group
  const parts = useMemo(() => layoutTurn(items), [items])
  const ended = !turnActive(turn.status)
  const answered = parts.some((p) => p.kind === 'answer')
  // The answer once the turn is over, as written (Markdown), to copy.
  const answer = ended ? parts.flatMap((p) => (p.kind === 'answer' && p.item.text ? [p.item.text] : [])).join('\n\n') : ''
  const m = useT()
  // Once it is over, the result comes first: the answer and the files it
  // made, then the one line that folds how it got there. A turn that was
  // steered keeps its order, as its steps belong between its messages.
  const { parts: shown, live } = activity
    ? withLiveProcess(parts)
    : { parts: ended && answered ? resultFirst(parts) : parts, live: undefined }
  const changed = useMemo(() => (ended ? summarizeProcess(items).changedPaths : []), [items, ended])
  const currentPlan = useMemo(() => latestPlan(items), [items])
  let processIndex = 0
  return (
    <section className="group/turn flex flex-col gap-3">
      {jobName && <ScheduledBy name={jobName} />}
      {shown.map((p) => {
        if (p.kind === 'process') {
          return (
            <Process
              key={`process-${processIndex++}`}
              items={p.items}
              activity={p === live ? activity : undefined}
              planId={currentPlan?.item.id}
              endedAt={turn.completedAt ?? undefined}
            />
          )
        }
        return (
          // Takes no box, so the section's gap stays; a search finds the item by it.
          <div key={p.item.id} data-item-id={p.item.id} className="contents">
            <ItemView item={p.item} editable={p.item.id === latest} />
            {p.kind === 'answer' && <ResultFiles paths={changed} />}
          </div>
        )
      })}
      {!answered && turn.status === 'completed' && <ResultFiles paths={changed} />}
      <TurnOutcome group={group} startedAt={startedAt} last={last} copy={answer ? <CopyButton text={answer} label={m.conversation.timeline.copyAnswer} /> : null} />
    </section>
  )
}

/** One message, its process, its answer: the answer moves ahead of the
 * process. Anything else stays as it happened. */
function resultFirst(parts: TurnPart[]): TurnPart[] {
  if (parts.length !== 3) return parts
  const [message, process, answer] = parts
  return message!.kind === 'message' && process!.kind === 'process' && answer!.kind === 'answer' ? [message!, answer!, process!] : parts
}

function ScheduledBy({ name }: { name: string }) {
  const m = useT()
  return (
    <div className="flex items-center justify-end gap-1.5 text-small text-fg-subtle">
      <CalendarClock size={14} /> {m.conversation.timeline.sentBy(name)}
    </div>
  )
}

function TurnOutcome({ group, startedAt, copy, last }: { group: TurnGroup; startedAt: string | undefined; copy: ReactNode; last: boolean }) {
  const { turn, items } = group
  const m = useT()
  const reason = continuationReason(turn, items)
  const actions = last && reason && <TurnActions group={group} />
  // The 24px button keeps to the line's height and its icon to the column's edge.
  const lead = copy && <span className="-my-1 -ml-1.5 flex">{copy}</span>
  // When the turn ended leads its line, shown always; the rest waits for a pointer.
  const at = <MessageTime at={turn.completedAt} />
  switch (turn.status) {
    case 'failed':
      return (
        <>
          <div className="flex items-center gap-1.5 text-small">
            {at}
            {lead}
          </div>
          <Callout tone="danger">
            {reason === 'emptySummary' ? (
              <>
                <p>{m.conversation.timeline.emptySummary}</p>
                <details className="mt-1 text-small text-fg-muted">
                  <summary className="cursor-pointer">{m.conversation.timeline.details}</summary>
                  <p className="selectable mt-1">{turn.error}</p>
                </details>
              </>
            ) : <p className="selectable">{turn.error || m.conversation.timeline.failed}</p>}
            {actions && <div className="mt-2">{actions}</div>}
          </Callout>
        </>
      )
    case 'interrupted':
      return (
        <div className="flex flex-wrap items-center gap-1.5 text-small text-fg-subtle">
          {at}
          {at && <span aria-hidden>·</span>}
          {lead}
          <Square size={10} fill="currentColor" aria-hidden /> {m.conversation.timeline.stopped(turn.error)}
          {actions}
        </div>
      )
    case 'completed': {
      const usage = usageLine(m, turn.usage)
      const facts = [turn.model.connection, startedAt && turn.completedAt && duration(m, startedAt, turn.completedAt), usage].filter(Boolean)
      // Which model, how long, how much: one step further, shown while the
      // turn is pointed at or focused (PRODUCT.md, principle 0).
      return (
        <>
          <div className="flex items-center gap-1.5 text-small text-fg-subtle tabular-nums">
            {at}
            <span className="flex min-w-0 items-center gap-1.5 opacity-0 transition-opacity duration-160 ease-standard group-focus-within/turn:opacity-100 group-hover/turn:opacity-100">
              {lead}
              {facts.length > 0 && <span className="truncate" title={facts.join(' · ')}>{facts.join(' · ')}</span>}
            </span>
          </div>
          {reason === 'limit' && (
            <div className="flex flex-wrap items-center gap-2 text-ui text-fg-muted">
              {m.conversation.timeline.callLimit}
              {actions}
            </div>
          )}
        </>
      )
    }
    case 'queued':
    case 'inProgress':
      return null
  }
}

function TurnActions({ group }: { group: TurnGroup }) {
  const { turn } = group
  const [sending, setSending] = useState<'continue' | 'retry'>()
  const t = useT().conversation.timeline
  const messages = turnMessages(group, turn.id)
  // Continuing works even if the original request is on an older page.
  // Retry replays the original inputs, including their attachments.
  function submit(action: 'continue' | 'retry') {
    if (sending) return
    setSending(action)
    const sent = action === 'continue'
      ? sendMessage(turn.threadId, { text: t.continueMessage, files: [] }, 'queue')
      : retryTurn(turn.threadId, messages)
    void sent.then(ok => { if (!ok) setSending(undefined) })
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="primary" icon={<Play size={12} />} disabled={!!sending} loading={sending === 'continue'} onClick={() => submit('continue')}>
        {t.continueTask}
      </Button>
      {turn.status === 'failed' && messages.length > 0 && (
        <Button size="sm" variant="ghost" icon={<RotateCcw size={14} />} disabled={!!sending} loading={sending === 'retry'} onClick={() => submit('retry')}>
          {t.retry}
        </Button>
      )}
    </div>
  )
}

/** A turn behind the one under way: the messages it will answer together,
 * those sent while the conversation was busy. */
function QueuedTurn({ messages, jobName }: { turn: TurnRow; messages: ItemRow[]; jobName: string | undefined }) {
  const m = useT()
  return (
    <div className="flex flex-col items-end gap-1">
      {jobName && <ScheduledBy name={jobName} />}
      {messages.map((message) => (
        <div key={message.id} data-item-id={message.id} className="flex flex-col items-end gap-1">
          <Attachments attachments={message.attachments} className="opacity-70" />
          {message.text && (
            <div className="max-w-130 rounded-2xl rounded-br-md border-2 border-dashed border-line-strong px-4.5 py-3 text-body break-words whitespace-pre-wrap text-fg-muted">{message.text}</div>
          )}
        </div>
      ))}
      <span className="flex items-center gap-1 text-small text-fg-subtle">
        <Clock size={14} /> {m.conversation.timeline.queued}
      </span>
    </div>
  )
}
