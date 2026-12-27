import { expect, it, vi } from 'vitest'
import type { ThreadRow, WorkspaceRow } from '@ollupi/protocol'
import { useConnection } from './connection'
import { useThreads } from '../domains/threads'
import { useWorkspaces } from '../domains/workspaces'
import { restoreIndex, trackIndex } from './historyIndex'

const data = vi.hoisted(() => new Map<string, string>())
vi.mock('../platform/desktop', () => ({
  desktop: { cache: {
    read: async (scope: string, id: string) => data.get(scope + id),
    write: async (scope: string, id: string, value: string) => data.set(scope + id, value),
  } },
}))

it('restores the shell before a network connection and ignores a stale restore', async () => {
  useConnection.setState({ backend: { status: 'ready', url: 'ws://localhost/', profile: 'a', token: 'token', cacheScope: 'a' } })
  const off = trackIndex()
  useWorkspaces.setState({ list: [{ id: 'w' } as WorkspaceRow] })
  useThreads.setState({ list: [{ id: 't' } as ThreadRow] })
  await Promise.resolve()
  off()
  useThreads.setState({ list: [] })
  useWorkspaces.setState({ list: [] })
  await restoreIndex(() => false)
  expect(useConnection.getState().synced).toBe(false)
  await restoreIndex(() => true)
  expect(useConnection.getState().synced).toBe(true)
  expect(useWorkspaces.getState().list[0]?.id).toBe('w')
  expect(useThreads.getState().list[0]?.id).toBe('t')
})
