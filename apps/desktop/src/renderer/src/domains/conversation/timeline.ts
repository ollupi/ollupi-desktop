import { type Timeline } from '@ollupi/core'
import { create } from 'zustand'
import { remember } from '../history'

interface ConversationStore {
  byThread: Record<string, Timeline>
  /** The threads being read now: the screen says so where the timeline goes. */
  loading: Record<string, true>
  /** Why a thread could not be read: the screen says so and offers a retry. */
  errors: Record<string, string>
}

export const useTimelines = create<ConversationStore>()(() => ({ byThread: {}, loading: {}, errors: {} }))

/** Notifications for a thread nobody opened are dropped: opening it reads
 * the current state. */
export function update(threadId: string, fn: (t: Timeline) => Timeline, persist = true): void {
  useTimelines.setState((s) => {
    const t = s.byThread[threadId]
    if (!t) return s
    const next = fn(t)
    if (next === t) return s
    if (persist) remember(threadId, next)
    return { byThread: { ...s.byThread, [threadId]: next } }
  })
}

export function store(threadId: string, t: Timeline, persist = true): void {
  if (persist) remember(threadId, t)
  useTimelines.setState((s) => ({ byThread: { ...s.byThread, [threadId]: t } }))
}

export function setLoading(threadId: string, on: boolean): void {
  useTimelines.setState((s) => {
    if (!!s.loading[threadId] === on) return s
    const loading = { ...s.loading }
    if (on) loading[threadId] = true
    else delete loading[threadId]
    return { loading }
  })
}

export function setError(threadId: string, error: string | undefined): void {
  useTimelines.setState((s) => {
    if ((s.errors[threadId] ?? undefined) === error) return s
    const errors = { ...s.errors }
    if (error) errors[threadId] = error
    else delete errors[threadId]
    return { errors }
  })
}

export function removeTimeline(threadId: string): void {
  remember(threadId, null)
  useTimelines.setState((s) => {
    if (!(threadId in s.byThread)) return s
    const { [threadId]: _, ...rest } = s.byThread
    return { byThread: rest }
  })
}

export function timelineFor(threadId: string): Timeline | undefined {
  return useTimelines.getState().byThread[threadId]
}

export function useTimeline(threadId: string | undefined): Timeline | undefined {
  return useTimelines((s) => (threadId ? s.byThread[threadId] : undefined))
}

/** Whether the thread's page is on its way, and why the last read failed. */
export function useThreadReading(threadId: string | undefined): { loading: boolean; error: string | undefined } {
  const loading = useTimelines((s) => !!(threadId && s.loading[threadId]))
  const error = useTimelines((s) => (threadId ? s.errors[threadId] : undefined))
  return { loading, error }
}
