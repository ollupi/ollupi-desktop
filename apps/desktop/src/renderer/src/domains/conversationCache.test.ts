import type { OllupiClient } from '@ollupi/client'
import { expect, it, vi } from 'vitest'
import { setClient, useConnection } from '../gateway/connection'
import { conversationDomain, openThread, timelineFor } from './conversation'

const disk = vi.hoisted(() => new Map<string, string>())
vi.mock('../platform/desktop', () => ({
  desktop: { cache: {
    read: async (scope: string, id: string) => disk.get(scope + id),
    write: async (scope: string, id: string, value: string | null) =>
      value === null ? disk.delete(scope + id) : disk.set(scope + id, value),
  } },
}))

function body() {
  return timelineFor('t')?.items.map(item => item.text).join(',') ?? ''
}

it('rehydrates a committed reply offline, reconciles on reconnect and removes deleted history', async () => {
  vi.stubGlobal('sessionStorage', { setItem: vi.fn(), removeItem: vi.fn() })
  const listeners = new Map<string, (event: unknown) => void>()
  const thread = { id: 't', workspaceId: 'w', title: 'test', status: 'idle' }
  const item = { id: 'i', type: 'agentMessage', turnId: 'turn', status: 'completed', seq: 1, updated: 1, text: 'first' }
  const result = { thread, seq: 1, items: [item], turns: [], hasMore: false }
  const client = {
    snapshot: vi.fn(async () => ({ result, newer: [] })),
    on(method: string, listener: (event: unknown) => void) {
      listeners.set(method, listener)
      return () => listeners.delete(method)
    },
  } as unknown as OllupiClient
  try {
    useConnection.setState({ backend: { status: 'ready', url: 'ws://localhost/', token: 'token', profile: 'p', cacheScope: 'one' }, gateway: 'connected' })
    setClient(client)
    const unbind = conversationDomain.bind!(client)
    await openThread('t')
    expect(body()).toBe('first')
    listeners.get('item/changed')!({ threadId: 't', seq: 2, item: { ...item, updated: 2, text: 'changed' } })
    unbind()
    conversationDomain.disconnect!()
    setClient(undefined)
    useConnection.setState({ gateway: 'reconnecting' })
    expect(body()).toBe('')
    await openThread('t')
    expect(body()).toBe('changed')
    expect(client.snapshot).toHaveBeenCalledTimes(1)
    result.items = [{ ...item, text: 'latest', updated: 3 }]
    result.seq = 3
    setClient(client)
    useConnection.setState({ gateway: 'connected' })
    conversationDomain.bind!(client)
    await conversationDomain.sync!(client)
    expect(body()).toBe('latest')
    listeners.get('thread/changed')!({ threadId: 't', seq: 4, thread: null })
    expect(body()).toBe('')
    expect(disk.has('onet')).toBe(false)
  } finally {
    setClient(undefined)
    vi.unstubAllGlobals()
  }
})
