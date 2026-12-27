import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, it } from 'vitest'
import { ConversationCache } from './conversationCache'

it('reopens history, isolates accounts and ignores late writes after switching', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ollupi-cache-'))
  let scope = 'one'
  const open = () => new ConversationCache(join(dir, 'history.sqlite'), () => ({
    status: 'ready', url: 'ws://localhost/', token: 'token', profile: 'a', cacheScope: scope,
  }))
  let cache = open()
  try {
    cache.write('one', '', 'index')
    cache.write('one', 'thread', 'reply')
    cache.close()
    cache = open()
    expect(cache.read('one', '')).toBe('index')
    scope = 'two'
    expect(cache.read('two', 'thread')).toBeUndefined()
    expect(cache.read('one', 'thread')).toBeUndefined()
    cache.write('one', 'thread', 'late')
    cache.write('two', 'thread', 'other')
    scope = 'one'
    expect(cache.read('one', 'thread')).toBe('reply')
    expect(cache.bytes('one')).toBe(10)
    cache.clear('one')
    expect(cache.bytes('one')).toBe(0)
    scope = 'two'
    expect(cache.read('two', 'thread')).toBe('other')
    scope = 'one'
    cache.write('one', 'thread', 'reply')
    cache.write('one', 'thread', null)
    expect(cache.read('one', 'thread')).toBeUndefined()
  } finally {
    cache.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
