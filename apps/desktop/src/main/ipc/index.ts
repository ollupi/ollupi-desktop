import { type AppInfo } from '../../shared/ipc'
import type { Db } from '../db'
import type { Backend } from '../backend/backend'
import type { LocalCloudflareStore } from '../backend/cloudflare'
import type { ServerStore } from '../backend/servers'
import type { LocalServer } from '../localServer'
import type { Bookmarks } from '../browser/bookmarks'
import type { BrowserTabs } from '../browser/tabs'
import type { History } from '../browser/history'
import type { Presence } from '../presence/presence'
import type { AppUpdater } from '../update'

import { registerBackend } from './backend'
import { registerBrowser } from './browser'
import { registerSystem } from './system'
import { registerProviders } from './providers'
import { registerUpdates } from './updates'
import { registerPresence } from './presence'
import { registerStorage } from './storage'

interface Services {
  backend: Backend
  servers: ServerStore
  local: LocalServer
  browser: BrowserTabs
  bookmarks: Bookmarks
  history: History
  updater: AppUpdater
  presence: Presence
  device: NonNullable<AppInfo['device']>
  cloudflare: LocalCloudflareStore
  db: Db
}

export function registerIpc(services: Services): void {
  registerBackend(services.backend, services.servers, services.local, services.cloudflare)
  registerBrowser(services.browser, services.bookmarks, services.history)
  registerSystem(services.backend, services.device)
  registerProviders()
  registerUpdates(services.updater)
  registerPresence(services.presence)
  registerStorage(services.backend, services.db)
}
