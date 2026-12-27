import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import { useConnection } from '../gateway/connection'
import { cachedMedia, mediaBytes, victims } from './mediaCache'

function select(cacheScope: string) {
  useConnection.setState({ backend: { status: 'ready', url: 'ws://localhost/', token: 'test', profile: 'p', cacheScope } })
}
afterEach(() => vi.unstubAllGlobals())

it('shares a download, restores offline and separates servers and environments', async () => {
  select('one')
  const get = vi.fn(async () => new Response('movie'))
  vi.stubGlobal('fetch', get)
  const path = '/workspaces/w/files/a.mp4?environmentId=one'
  await Promise.all([cachedMedia(path), cachedMedia(path)])
  expect(await (await cachedMedia(path, { offline: true })).text()).toBe('movie')
  expect(get).toHaveBeenCalledTimes(1)
  await expect(cachedMedia(path + '2', { offline: true })).rejects.toThrow()
  select('two')
  await expect(cachedMedia(path, { offline: true })).rejects.toThrow()
  expect(get).toHaveBeenCalledTimes(1)
})

it('checks validators for same-size replacements, deduplicates immutable attachments and honors refresh', async () => {
  select('etag')
  let value = 'first'
  let downloads = 0
  vi.stubGlobal('fetch', async (_: URL, init: RequestInit) => {
    const head = init.method === 'HEAD'
    if (!head) downloads++
    return new Response(head ? null : value, { headers: { ETag: value } })
  })
  await cachedMedia('/a.png')
  await cachedMedia('/a.png')
  expect(downloads).toBe(1)
  value = 'other'
  expect(await (await cachedMedia('/a.png', { size: 5 })).text()).toBe(value)
  await cachedMedia('/a.png', { refresh: true })
  expect(downloads).toBe(3)
  await cachedMedia('/attachment', { immutable: true })
  await cachedMedia('/attachment', { immutable: true })
  expect(downloads).toBe(4)
})

it('reuses unversioned files briefly, then fetches new content', async () => {
  select('ttl')
  const get = vi.fn(async () => new Response('abc'))
  vi.stubGlobal('fetch', get)
  await cachedMedia('/p')
  await cachedMedia('/p', { size: 3 })
  expect(get).toHaveBeenCalledTimes(1)
  await cachedMedia('/p', { size: 4 })
  expect(get).toHaveBeenCalledTimes(2)
  const now = Date.now()
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 301_000)
  try {
    await cachedMedia('/p')
    expect(get).toHaveBeenCalledTimes(3)
  } finally {
    clock.mockRestore()
  }
})

it('evicts the least recently used files first by byte budget', () => {
  const entries = [2, 1, 3].map(used => ({ key: String(used), used, size: 5, fetched: 0, validator: null }))
  expect(victims(entries, 9)).toEqual(['1', '2'])
})

it('clears only the selected profile and rejects late writes from a previous generation', async () => {
  vi.stubGlobal('fetch', async () => new Response('bytes'))
  select('keep')
  await cachedMedia('/file')
  select('remove')
  await cachedMedia('/file')
  expect(await mediaBytes('remove')).toBe(5)
  const late = cachedMedia('/late')
  await mediaBytes('remove', true)
  await late
  expect(await mediaBytes('remove')).toBe(0)
  await expect(cachedMedia('/file', { offline: true })).rejects.toThrow()
  select('keep')
  expect(await mediaBytes('keep')).toBe(5)
})
