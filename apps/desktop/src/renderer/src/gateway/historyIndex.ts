import { retryThread } from '../domains/conversation'
import { openThreadId } from '../domains/navigation'
import { useEnvironments } from '../domains/environments'
import { fromHistory, remember } from '../domains/history'
import { restoreThreads, useThreads } from '../domains/threads'
import { useWorkspaces } from '../domains/workspaces'
import { useConnection } from './connection'

function index() {
  const { list, more } = useThreads.getState()
  return { environments: useEnvironments.getState(), workspaces: useWorkspaces.getState().list, list, more }
}

// Restore before binding the gateway so a late disk read cannot replace live rows.
export async function restoreIndex(current: () => boolean): Promise<void> {
  const saved = await fromHistory<ReturnType<typeof index>>('')
  if (!current() || !saved || !Array.isArray(saved.list) || !Array.isArray(saved.workspaces) ||
    !Array.isArray(saved.environments?.list) || !Array.isArray(saved.environments.providers) || !saved.more) return
  useEnvironments.setState(saved.environments)
  useWorkspaces.setState({ list: saved.workspaces })
  restoreThreads(saved.list, saved.more)
  useConnection.setState({ synced: true })
  const id = openThreadId()
  if (id && saved.list.some((t) => t.id === id)) await retryThread(id)
}

export function trackIndex(): () => void {
  let pending = false
  let stopped = false
  const save = () => {
    if (pending) return
    pending = true
    queueMicrotask(() => {
      pending = false
      if (!stopped && !useThreads.getState().syncing) remember('', index())
    })
  }
  save()
  const off = [useEnvironments.subscribe(save), useWorkspaces.subscribe(save), useThreads.subscribe(save)]
  return () => {
    stopped = true
    off.forEach((unsubscribe) => unsubscribe())
  }
}
