import { gatewayFetch } from '../gateway/http'
import { cacheScope } from '../gateway/connection'

const budget = 2 * 1024 ** 3
const freshness = 5 * 60_000
interface Entry {
  key: string
  size: number
  used: number
  fetched: number
  validator: string | null
}
type Hit = { meta: Entry; blob: Blob }

// Keep large blobs out of IPC and out of the metadata scan used for LRU.
let opening: Promise<IDBDatabase> | undefined
function database(): Promise<IDBDatabase> {
  return opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('ollupi-media', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('meta', { keyPath: 'key' })
      request.result.createObjectStore('files')
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close()
        opening = undefined
      }
      resolve(request.result)
    }
  })
}

async function lookup(key: string): Promise<Hit | undefined> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['meta', 'files'], 'readwrite')
    const meta = tx.objectStore('meta')
    const row = meta.get(key)
    const file = tx.objectStore('files').get(key)
    let hit: Hit | undefined
    file.onsuccess = () => {
      if (row.result && file.result instanceof Blob && row.result.size === file.result.size) {
        hit = { meta: row.result, blob: file.result }
        meta.put({ ...hit.meta, used: Date.now() })
      }
    }
    tx.oncomplete = () => resolve(hit)
    tx.onabort = () => reject(tx.error)
  })
}

export function victims(entries: Entry[], limit: number): string[] {
  let bytes = entries.reduce((sum, e) => sum + e.size, 0)
  const remove: string[] = []
  for (const e of entries.sort((a, b) => a.used - b.used)) {
    if (bytes <= limit) break
    bytes -= e.size
    remove.push(e.key)
  }
  return remove
}

async function discard(key: string): Promise<void> {
  const db = await database()
  const tx = db.transaction(['meta', 'files'], 'readwrite')
  tx.objectStore('files').delete(key)
  tx.objectStore('meta').delete(key)
}

export function forgetMedia(path: string): void {
  const scope = cacheScope()
  if (scope) void discard(JSON.stringify([scope, path])).catch(() => {})
}

async function save(key: string, blob: Blob, validator: string | null): Promise<void> {
  if (!blob.size || blob.size > budget) return discard(key)
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['meta', 'files'], 'readwrite')
    const meta = tx.objectStore('meta')
    const files = tx.objectStore('files')
    const rows = meta.getAll()
    rows.onsuccess = () => {
      const others = (rows.result as Entry[]).filter((e) => e.key !== key)
      for (const old of victims(others, budget - blob.size)) {
        files.delete(old)
        meta.delete(old)
      }
      const now = Date.now()
      files.put(blob, key)
      meta.put({ key, size: blob.size, fetched: now, used: now, validator })
    }
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
  })
}

// A clear must also retire unfinished downloads, or a slow video could
// repopulate the cache immediately after the user emptied it.
const generations = new Map<string, number>()
const pending = new Map<string, Promise<Blob>>()

export async function mediaBytes(scope: string, clear = false): Promise<number> {
  if (scope !== cacheScope()) throw new Error('Server changed')
  if (clear) generations.set(scope, (generations.get(scope) ?? 0) + 1)
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['meta', 'files'], clear ? 'readwrite' : 'readonly')
    const meta = tx.objectStore('meta')
    const rows = meta.openCursor()
    let bytes = 0
    rows.onsuccess = () => {
      const cursor = rows.result
      if (!cursor) return
      const row: Entry = cursor.value
      if (row.key.startsWith('[' + JSON.stringify(scope) + ',')) {
        if (clear) {
          tx.objectStore('files').delete(row.key)
          cursor.delete()
        } else bytes += row.size
      }
      cursor.continue()
    }
    tx.oncomplete = () => resolve(bytes)
    tx.onabort = () => reject(tx.error)
  })
}
const validatorOf = (r: Response) => r.headers.get('etag') ?? r.headers.get('last-modified')

export interface MediaOptions {
  immutable?: boolean
  offline?: boolean
  size?: number
  refresh?: boolean
}

export async function cachedMedia(path: string, options: MediaOptions = {}): Promise<Blob> {
  const scope = cacheScope()
  if (!scope) return (await gatewayFetch(path)).blob()
  const key = JSON.stringify([scope, path])
  const generation = generations.get(scope) ?? 0
  const request = JSON.stringify([key, generation, !!options.offline, !!options.refresh, options.size])
  let work = pending.get(request)
  if (!work) {
    work = load(scope, key, path, options, generation).finally(() => pending.delete(request))
    pending.set(request, work)
  }
  const blob = await work
  if (cacheScope() !== scope) throw new Error('Server changed')
  return blob
}

async function load(scope: string, key: string, path: string, options: MediaOptions, generation: number): Promise<Blob> {
  const hit = await lookup(key).catch(() => undefined)
  if (scope !== cacheScope()) throw new Error('Server changed')
  if (options.offline) {
    if (hit) return hit.blob
    throw new Error('Media not cached')
  }
  if (hit && !options.refresh && (options.size === undefined || options.size === hit.meta.size)) {
    if (options.immutable) return hit.blob
    if (hit.meta.validator) {
      const head = await gatewayFetch(path, { method: 'HEAD', cache: 'no-store' }).catch(() => undefined)
      if (head && validatorOf(head) === hit.meta.validator) return hit.blob
      if (scope !== cacheScope()) throw new Error('Server changed')
    } else if (Date.now() - hit.meta.fetched < freshness) return hit.blob
  }
  const response = await gatewayFetch(path, { cache: 'no-store' })
  const blob = await response.blob()
  if (response.status === 200 && (generations.get(scope) ?? 0) === generation) await save(key, blob, validatorOf(response)).catch(() => {})
  return blob
}
