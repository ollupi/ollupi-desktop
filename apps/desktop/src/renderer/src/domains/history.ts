import { PROTOCOL_SHA256 } from '@ollupi/protocol'
import { cacheScope } from '../gateway/connection'
import { desktop } from '../platform/desktop'

export async function fromHistory<T>(id: string): Promise<T | undefined> {
  const scope = cacheScope()
  if (!scope || !desktop.cache) return
  try {
    const raw = await desktop.cache.read(scope, id)
    if (!raw || scope !== cacheScope()) return
    const entry = JSON.parse(raw)
    if (entry?.version === PROTOCOL_SHA256) return entry.data
  } catch {
    // A missing, damaged or incompatible entry is a miss.
  }
}

export function remember(id: string, data: unknown): void {
  const scope = cacheScope()
  if (!scope || !desktop.cache) return
  const value = data === null ? null : JSON.stringify({ version: PROTOCOL_SHA256, data })
  void desktop.cache.write(scope, id, value).catch(() => {})
}
