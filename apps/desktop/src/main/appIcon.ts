// All themes share the gold and sky-blue eyes. Both theme filenames are
// exported from the same SVG. Finder uses the packaged Ollupi.icns.

import { app } from 'electron'
import { join } from 'node:path'
import type { AppTheme } from '../shared/ipc'

export function setAppIcon(theme: AppTheme): void {
  const file = theme === 'dusk' ? 'app-icon-dusk-1024.png' : 'app-icon-1024.png'
  const dir = app.isPackaged ? join(process.resourcesPath, 'brand') : join(app.getAppPath(), '..', '..', 'assets', 'brand', 'png')
  app.dock?.setIcon(join(dir, file))
}
