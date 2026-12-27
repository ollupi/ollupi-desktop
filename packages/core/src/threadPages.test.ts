import type { ThreadRow } from '@ollupi/protocol'
import { expect, it } from 'vitest'
import { mergeThreadPages } from './threadPages'

const row = (id: string, title = id): ThreadRow => ({
  id, title, workspaceId: 'w', status: 'idle', settings: { permissions: {} }, createdAt: '', updatedAt: '',
})

it('preserves newer events, including deletions, across overlapping pages', () => {
  const versions = new Map([['deleted', 8], ['renamed', 8]])
  const merged = mergeThreadPages([row('renamed', 'new')], versions, [
    { data: [row('deleted'), row('renamed'), row('both')], seq: 7, hasMore: true },
    { data: [row('both', 'later')], seq: 9, hasMore: false },
  ], false)
  expect(merged.list.map(t => t.title).sort()).toEqual(['later', 'new'])
  expect(merged.versions.get('both')).toBe(9)
  expect(versions.has('both')).toBe(false)
})

it('reinstates an equal-version page without duplicating its rows', () => {
  const archived = { ...row('a'), archivedAt: '2026-01-01' }
  const page = { data: [archived], seq: 10, hasMore: false }
  const result = mergeThreadPages([], new Map([['a', 10]]), [page, page], true)
  expect(result.list).toEqual([archived])
})
