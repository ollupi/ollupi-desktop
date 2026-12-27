import { ipcMain } from 'electron'
import { IpcChannel, type PresenceAck, type PresenceContext } from '../../shared/ipc'
import type { Presence } from '../presence/presence'

export function registerPresence(presence: Presence): void {
  // The renderer says what is on screen; the main process watches the window
  // and the idle clock itself and keeps the time in the server's database.
  ipcMain.on(IpcChannel.PresenceContext, (_event, context: unknown) => presence.setContext(presenceContext(context)))
  ipcMain.on(IpcChannel.PresenceAck, (_event, ack: unknown) => {
    const answer = presenceAck(ack)
    if (answer) presence.onAck(answer)
  })
}

/** The conversation on screen, or null when the window shows none. A payload
 * that is not one is read as none: the window saying what it shows must not be
 * able to throw inside the main process. */
function presenceContext(value: unknown): PresenceContext | null {
  if (value === null || typeof value !== 'object') return null
  const context = value as Partial<PresenceContext>
  if (typeof context.threadId !== 'string' || typeof context.workspaceId !== 'string') return null
  if (!context.threadId) return null
  return { threadId: context.threadId, workspaceId: context.workspaceId }
}

/** The renderer's answer to one batch of stretches. */
function presenceAck(value: unknown): PresenceAck | null {
  const ack = value as Partial<PresenceAck> | null
  if (!ack || typeof ack.batch !== 'string') return null
  const outcome = ack.outcome
  if (outcome !== 'wrote' && outcome !== 'refused' && outcome !== 'failed') return null
  return { batch: ack.batch, outcome }
}
