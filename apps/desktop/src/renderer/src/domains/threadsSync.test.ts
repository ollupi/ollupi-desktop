// The thread list is kept across a reconnect, so a row that went away while
// the window was disconnected has no event to say so. The sync reads the
// range the list covered again and drops the rows the pages did not give
// back, while a row announced during that read stays.

import type { OllupiClient } from '@ollupi/client'
import type { ThreadRow, WorkspaceRow } from '@ollupi/protocol'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../platform/desktop', () => ({ desktop: { browser: { forget: vi.fn() } } }))

import { loadArchivedThreads, restoreThreads, useArchivedThreads, threadsDomain, useThreads } from './threads'
import { setClient } from '../gateway/connection'
import { useWorkspaces } from './workspaces'

const settings = { permissions: {} }

const workspace = (id: string): WorkspaceRow => ({
  id,
  name: id,
  environmentId: 'e',
  rootPath: '',
  kind: 'scratch',
  providers: {},
  settings,
  createdAt: '',
  updatedAt: '',
})

const thread = (id: string, updatedAt: string): ThreadRow => ({
  id,
  workspaceId: 'w',
  title: id,
  settings,
  status: 'idle',
  createdAt: updatedAt,
  updatedAt,
})

interface Page {
  data: ThreadRow[]
  seq: number
  hasMore: boolean
}

/** A gateway answering thread/list from the pages given, and letting the
 * test announce a change while a read is on its way. */
function gateway(pages: Record<string, Page[]>, duringRead?: () => void) {
  const listeners = new Map<string, ((params: unknown) => void)[]>()
  const asked = new Map<string, number>()
  const client = {
    on(method: string, listener: (params: unknown) => void) {
      listeners.set(method, [...(listeners.get(method) ?? []), listener])
      return () => {}
    },
    call: async (_method: string, params: { workspaceId: string }) => {
      const n = asked.get(params.workspaceId) ?? 0
      asked.set(params.workspaceId, n + 1)
      duringRead?.()
      return pages[params.workspaceId]![Math.min(n, pages[params.workspaceId]!.length - 1)]!
    },
  } as unknown as OllupiClient
  const announce = (params: unknown) => {
    for (const listener of listeners.get('thread/changed') ?? []) listener(params)
  }
  return { client, announce, asked }
}

describe('the thread list after a reconnect', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} })
    vi.stubGlobal('document', { addEventListener: () => {}, removeEventListener: () => {}, hidden: true, hasFocus: () => false })
    threadsDomain.disconnect!()
    useWorkspaces.setState({ list: [workspace('w')] })
  })

  it('drops a thread deleted while the window was away', async () => {
    const a = thread('a', '2026-01-02T00:00:00Z')
    const b = thread('b', '2026-01-01T00:00:00Z')
    useThreads.setState({ list: [a, b], more: { w: true } })
    const { client } = gateway({ w: [{ data: [a], seq: 5, hasMore: false }] })

    await threadsDomain.sync!(client)

    expect(useThreads.getState().list.map((t) => t.id)).toEqual(['a'])
    expect(useThreads.getState().more).toEqual({ w: false })
  })

  it('ignores a completed page if its client closes before reconciliation', async () => {
    const old = thread('previous', '')
    const next = thread('next', '')
    const { client } = gateway({ w: [{ data: [old], seq: 7, hasMore: false }] })
    const pending = threadsDomain.sync!(client)
    Object.defineProperty(client, 'isClosed', { value: true })
    threadsDomain.disconnect!()
    restoreThreads([next], { w: true })
    await pending
    expect(useThreads.getState().list).toEqual([next])
    expect(useThreads.getState().more).toEqual({ w: true })
  })

  it('keeps a thread announced while the pages were on their way', async () => {
    const a = thread('a', '2026-01-02T00:00:00Z')
    const b = thread('b', '2026-01-03T00:00:00Z')
    useThreads.setState({ list: [a], more: { w: false } })
    const { client, announce } = gateway({ w: [{ data: [a], seq: 5, hasMore: false }] }, () =>
      announce({ threadId: b.id, thread: b, seq: 6 }),
    )
    threadsDomain.bind!(client)

    await threadsDomain.sync!(client)

    expect(useThreads.getState().list.map((t) => t.id)).toEqual(['b', 'a'])
  })

  it('keeps each page’s version when a live rename arrives between pages', async () => {
    const rows = Array.from({ length: 51 }, (_, i) => thread(String(i), new Date(1700000000000 - i * 1000).toISOString()))
    restoreThreads(rows, { w: false })
    let count = 0
    const { client, announce } = gateway({ w: [
      { data: rows.slice(0, 50), seq: 5, hasMore: true },
      { data: rows.slice(50), seq: 7, hasMore: false },
    ] }, () => {
      if (++count === 2) announce({ threadId: '0', thread: { ...rows[0], title: 'live' }, seq: 6 })
    })
    const off = threadsDomain.bind!(client)
    await threadsDomain.sync!(client)
    off()
    expect(count).toBe(2)
    expect(useThreads.getState().list.find(t => t.id === '0')?.title).toBe('live')
  })

  it('keeps the archive when reconnecting at the same commit', async () => {
    const row = { ...thread('a', ''), archivedAt: '2026-12-27' }
    const page = { data: [row], seq: 8, hasMore: false }
    const client = { call: async () => page } as unknown as OllupiClient
    useWorkspaces.setState({ list: [] })
    setClient(client)
    try {
      await loadArchivedThreads('start')
      expect(useArchivedThreads.getState().list).toEqual([row])
      threadsDomain.closed!()
      await threadsDomain.sync!(client)
      expect(useArchivedThreads.getState().list).toEqual([row])
    } finally {
      setClient(undefined)
    }
  })
})
