import { ipcMain, net } from 'electron'
import { apiTypes, IpcChannel, type ApiType } from '../../shared/ipc'
import { providerBalance } from '../balance'
import { listModels } from '../models'
import { text } from './validation'

export function registerProviders(): void {
  ipcMain.handle(IpcChannel.ListModels, (_event, type: unknown, baseUrl: unknown, apiKey: unknown) => {
    if (!apiTypes.includes(type as ApiType)) throw new Error('expected an API type')
    if (typeof baseUrl !== 'string' || typeof apiKey !== 'string') throw new Error('expected a base URL and an API key')
    return listModels(net.fetch, type as ApiType, baseUrl, apiKey)
  })
  ipcMain.handle(IpcChannel.Balance, (_event, baseUrl: unknown, apiKey: unknown) => providerBalance(net.fetch, text(baseUrl), text(apiKey)))
}
