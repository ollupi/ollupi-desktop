import { app, ipcMain } from 'electron'
import { join } from 'node:path'
import { IpcChannel } from '../../shared/ipc'
import { ConversationCache } from '../conversationCache'
import type { Db } from '../db'
import type { Backend } from '../backend/backend'
import { text } from './validation'

export function registerStorage(backend: Backend, db: Db): void {
  const cache = new ConversationCache(join(app.getPath('userData'), 'ConversationCache', 'history.sqlite'), () => backend.state)
  ipcMain.handle(IpcChannel.CacheBytes, (_, scope) => cache.bytes(scope))
  ipcMain.handle(IpcChannel.CacheClear, (_, scope) => cache.clear(scope))
  ipcMain.handle(IpcChannel.CacheRead, (_, scope, id) => cache.read(scope, id))
  ipcMain.handle(IpcChannel.CacheWrite, (_, scope, id, value) => cache.write(scope, id, value))
  app.once('will-quit', () => cache.close())

  function focusKey(scope: unknown): string {
    const state = backend.state
    if (state.status !== 'ready' || !state.cacheScope || state.cacheScope !== scope) throw new Error('Server changed')
    return 'radar.focus.' + state.cacheScope
  }
  ipcMain.handle(IpcChannel.RadarFocus, (_, scope) => db.get(focusKey(scope)) ?? '')
  ipcMain.handle(IpcChannel.RadarSaveFocus, (_, scope, focus) => db.set(focusKey(scope), text(focus)))
}
