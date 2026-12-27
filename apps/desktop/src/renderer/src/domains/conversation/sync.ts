import { ConnectionClosedError, errorMessage, RpcError, type OllupiClient } from '@ollupi/client'
import { applyEvent, oldestSeq, prependPage, refreshFromPage, timelineFromPage, type Timeline, type TimelineEvent, type TimelineEventName } from '@ollupi/core'
import { ErrorCode, type ThreadPageResult } from '@ollupi/protocol'
import { cacheScope, gateway, identity, useConnection } from '../../gateway/connection'
import type { Domain } from '../../gateway/domain'
import { run } from '../../gateway/run'
import { t } from '../../i18n'
import { clearAttachments } from '../attachments'
import { focusItem, go, openThreadId, useNavigation } from '../navigation'
import { notify } from '../notices'
import { fromHistory } from '../history'
import { rememberOutcome } from '../threadOutcomes'
import { missingThread, resumedThread } from '../threads'
import { removeTimeline, setError, setLoading, store, timelineFor, update, useTimelines } from './timeline'

/** Items per page; the gateway also cuts a page at about 4 MB and then
 * reports hasMore. */
const PAGE_SIZE = 100
/** A page that has not come in this long is no longer waited for; it may
 * still be on its way, and is passed over when it comes. */
const READ_TIMEOUT_MS = 60_000

/** Threads whose timeline may have missed changes while the gateway was
 * away. One shows what it has until its latest page arrives. */
const stale = new Set<string>()

/** The read in flight for each thread, so two opens of one thread ask once. */
const reading = new Map<string, Promise<void>>()

/** The thread is no longer in ollupi (deleted, or gone while this window
 * was away): it leaves the list, and the screen goes to a new conversation. */
function gone(threadId: string): void {
  removeTimeline(threadId)
  stale.delete(threadId)
  missingThread(threadId)
}

const TIMELINE_EVENTS: TimelineEventName[] = ['thread/changed', 'turn/changed', 'item/changed', 'item/delta']

/** Reads a thread's latest page with what changed in it while the page was
 * on its way, which the page does not have: nothing holds the thread until
 * the page arrives, so those changes found no timeline to go to. replay
 * applies them to the timeline made from the page, and gives undefined
 * when one of them deleted the thread. */
async function resume(client: OllupiClient, threadId: string): Promise<{ page: ThreadPageResult; replay: (t: Timeline) => Timeline | undefined }> {
  const { result: page, newer } = await client.snapshot('thread/resume', { threadId, limit: PAGE_SIZE }, TIMELINE_EVENTS)
  const mine = newer.filter((e) => e.params.threadId === threadId)
  const replay = (t: Timeline) => {
    if (mine.some((e) => e.method === 'thread/changed' && !e.params.thread)) return undefined
    return mine.reduce((acc, e) => applyEvent(acc, e), t)
  }
  return { page, replay }
}

/** Reads a thread into its timeline: one read at a time, none for a thread
 * already held and not stale, and always one when again. The screen says it
 * is loading, and a failure is kept for it to show; a thread held already
 * stays on screen. */
function readThread(threadId: string, again = false): Promise<void> {
  const running = reading.get(threadId)
  if (running) return running
  if (!again && !stale.has(threadId) && timelineFor(threadId)) return Promise.resolve()
  const read = load(threadId).finally(() => {
    if (reading.get(threadId) === read) reading.delete(threadId)
  })
  reading.set(threadId, read)
  return read
}

async function load(threadId: string): Promise<void> {
  const owner = identity()
  const scope = cacheScope()
  let before = timelineFor(threadId)
  setLoading(threadId, true)
  setError(threadId, undefined)
  try {
    if (!before && scope) {
      const cached = await fromHistory<Timeline>(threadId)
      if (owner !== identity() || scope !== cacheScope()) return
      if (cached?.thread?.id === threadId && Array.isArray(cached.items) && Array.isArray(cached.turns)) {
        before = cached
        stale.add(threadId)
        store(threadId, cached, false)
      }
    }
    if (before && scope && useConnection.getState().gateway !== 'connected') return
    const { page, replay } = await resume(gateway(), threadId)
    if (owner !== identity() || scope !== cacheScope()) return
    // A long absence may have left a gap larger than one page.
    const pageIds = new Set(page.items.map((i) => i.id))
    const overlaps = before?.items.some((old) => pageIds.has(old.id))
    const t = replay(before && overlaps && page.hasMore ? refreshFromPage(before, page) : timelineFromPage(page))
    if (!t) {
      gone(threadId)
      return
    }
    stale.delete(threadId)
    store(threadId, t)
    const lastReply = t.turns.findLast((turn) => turn.completedAt && turn.completedAt === t.thread.repliedAt)
    if (lastReply) rememberOutcome(lastReply)
    // The row the page carries is the newest the list can know of this
    // thread: one read again after a reconnect may have changed while away.
    resumedThread(t.thread, page.seq)
  } catch (err) {
    // A thread gone since it was opened leaves; any other failure leaves
    // what was on screen and says what happened, so it can be asked again.
    if (owner !== identity() || scope !== cacheScope()) return
    if (err instanceof RpcError && err.code === ErrorCode.notFound) {
      gone(threadId)
      return
    }
    // The connection ending is no failure of the read: what is held stays,
    // and the next connection reads it again.
    if (err instanceof ConnectionClosedError) {
      stale.add(threadId)
      return
    }
    stale.add(threadId)
    setError(threadId, errorMessage(err))
    if (before) notify(t().errors.failed(t().errors.thread.open, errorMessage(err)))
  } finally {
    if (owner === identity()) setLoading(threadId, false)
  }
}

export const conversationDomain: Domain = {
  bind: (client) => {
    const apply = (e: TimelineEvent) => update(e.params.threadId, (t) => applyEvent(t, e), e.method !== 'item/delta')
    const offs = [
      // A renamed or archived thread changes its row; a deleted one is gone.
      client.on('thread/changed', (params) =>
        params.thread
          ? apply({ method: 'thread/changed', params })
          : removeTimeline(params.threadId),
      ),
      client.on('turn/changed', (params) => apply({ method: 'turn/changed', params })),
      client.on('item/changed', (params) => apply({ method: 'item/changed', params })),
      client.on('item/delta', (params) => apply({ method: 'item/delta', params })),
    ]
    return () => offs.forEach((off) => off())
  },
  // Events were missed while disconnected: the open thread is read again
  // now; the others keep what they show, marked stale, until opened.
  sync: async () => {
    for (const id of Object.keys(useTimelines.getState().byThread)) stale.add(id)
    const open = openThreadId()
    if (!open) return
    stale.delete(open)
    await readThread(open, true)
  },
  // The connection is gone, another may come: what is loaded can stay.
  closed: () => {
    for (const id of Object.keys(useTimelines.getState().byThread)) stale.add(id)
    useTimelines.setState({ loading: {} })
  },
  disconnect: () => {
    clearAttachments()
    stale.clear()
    reading.clear()
    useTimelines.setState({ byThread: {}, loading: {}, errors: {} })
  },
}

/** Opens a thread. thread/resume also makes the gateway re-send requests
 * still waiting in it. A thread already held shows at once and is read
 * again only when it is stale. */
export function openThread(threadId: string): Promise<void> {
  go({ kind: 'thread', threadId })
  return readThread(threadId)
}

/** Resume the conversation behind the management pages and catch up after reconnects. */
export function returnToConversation(): void {
  const { previous } = useNavigation.getState()
  go(previous ?? { kind: 'draft', workspaceId: undefined })
  if (previous?.kind === 'thread') void readThread(previous.threadId)
}

/** Reads a thread again after a failed read. */
export function retryThread(threadId: string): Promise<void> {
  return readThread(threadId, true)
}

/** Opens a thread at one of its items: earlier pages are read until the
 * item's seq is loaded, then the timeline brings it into view. */
export async function openThreadAt(threadId: string, itemId: string, seq: number): Promise<void> {
  const owner = identity()
  await openThread(threadId)
  if (owner !== identity()) return
  await run((e) => e.thread.earlier, async () => {
    for (;;) {
      const t = timelineFor(threadId)
      const beforeSeq = t && oldestSeq(t)
      if (!t?.hasMore || beforeSeq === undefined || beforeSeq <= seq) return
      const page = await gateway().call('thread/read', { threadId, beforeSeq, limit: PAGE_SIZE }, READ_TIMEOUT_MS)
      update(threadId, (cur) => prependPage(cur, page))
    }
  })
  if (owner === identity() && openThreadId() === threadId) focusItem({ threadId, itemId })
}

export function loadOlder(threadId: string): Promise<void | undefined> {
  return run((e) => e.thread.earlier, async () => {
    const t = timelineFor(threadId)
    const beforeSeq = t && oldestSeq(t)
    if (!t?.hasMore || beforeSeq === undefined) return
    const page = await gateway().call('thread/read', { threadId, beforeSeq, limit: PAGE_SIZE }, READ_TIMEOUT_MS)
    update(threadId, (cur) => prependPage(cur, page))
  })
}
