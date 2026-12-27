import { ipcMain } from 'electron'
import { IpcChannel, type UpdateState } from '../../shared/ipc'
import { broadcast } from '../window'
import type { AppUpdater } from '../update'

export function registerUpdates(updater: AppUpdater): void {
  ipcMain.handle(IpcChannel.UpdateState, () => updater.state)
  // A check the person asks for also lists betas; the automatic ones in the
  // updater look at stable releases only.
  ipcMain.handle(IpcChannel.UpdateCheck, () => updater.check({ prerelease: true }))
  ipcMain.handle(IpcChannel.UpdateDownload, () => updater.download())
  ipcMain.handle(IpcChannel.UpdateRestart, () => updater.restart())
  updater.on('state', (state: UpdateState) => broadcast(IpcChannel.UpdateChanged, state))
}
