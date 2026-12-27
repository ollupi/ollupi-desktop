// The current gateway connection and its state. Domains reach the client
// through gateway(); the session sets it. Kept apart from the session so
// domains do not import the module that imports them.

import type { OllupiClient } from '@ollupi/client'
import { create } from 'zustand'
import type { BackendState } from '../../../shared/ipc'
import { t } from '../i18n'

export type GatewayStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting'

export interface Identity {
  key: string
  profile: string
}

interface ConnectionStore {
  /** Stable through a restart. A new object invalidates work from a previous visit. */
  identity?: Identity
  backend: BackendState
  gateway: GatewayStatus
  /** Why the last connection attempt failed or the socket closed. */
  lastError: string | undefined
  /** True once the server in use has synced at least once: a reconnect
   * keeps it, another server, or none, clears it and the shell waits for
   * that server's own first sync. */
  synced: boolean
  /** Set when the gateway serves a different contract than the one the UI's
   * types were generated from (initialize's protocolSha256). */
  contractMismatch: { server: string; ui: string } | undefined
}

export const useConnection = create<ConnectionStore>()(() => ({
  backend: { status: 'starting' },
  gateway: 'idle',
  lastError: undefined,
  synced: false,
  contractMismatch: undefined,
}))

let client: OllupiClient | undefined

export function setClient(c: OllupiClient | undefined): void {
  client = c
}

/** The live client. Actions call this; offline it throws, and the action's
 * error reaches the user as a notice. */
export function gateway(): OllupiClient {
  if (!client || client.isClosed) throw new Error(t().errors.notConnected)
  return client
}

export function cacheScope(): string | undefined {
  const backend = useConnection.getState().backend
  return backend.status === 'ready' ? backend.cacheScope : undefined
}

/** The main process supplies an opaque key. The renderer preview has no cache. */
export function setBackend(backend: BackendState): boolean {
  const previous = useConnection.getState().identity
  let identity = previous
  if (backend.status === 'unset') identity = undefined
  if (backend.status === 'ready') {
    const key = backend.cacheScope ?? JSON.stringify([backend.url, backend.profile])
    if (previous?.key !== key) identity = { key, profile: backend.profile }
  }
  const changed = previous !== identity
  useConnection.setState({ backend, identity, ...(changed ? { synced: false, lastError: undefined, contractMismatch: undefined } : {}) })
  return changed
}

export function identity(): Identity | undefined {
  return useConnection.getState().identity
}
