import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, shell, type WebContents } from 'electron'
import { writeFile } from 'node:fs/promises'
import { basename, isAbsolute, join } from 'node:path'
import { appThemes, colorSchemes, IpcChannel, type AppTheme, type AppInfo, type ColorScheme, type ContextMenuItem, type ThreadNotice } from '../../shared/ipc'
import { setAppIcon } from '../appIcon'
import { broadcast, showBreakoutOverlay } from '../window'
import { setBadge, showNotice } from '../notices'
import type { Backend } from '../backend/backend'
import { text } from './validation'

export function registerSystem(backend: Backend, device: NonNullable<AppInfo['device']>): void {
  const info: AppInfo = { version: app.getVersion(), platform: process.platform, userHome: app.getPath('home'), device }
  ipcMain.handle(IpcChannel.Info, () => info)
  ipcMain.handle(IpcChannel.Notify, (_event, notice: unknown) => {
    const n = notice as ThreadNotice
    const scope = backend.state.status === 'ready' && backend.state.cacheScope
    showNotice({ threadId: text(n?.threadId), title: text(n?.title), body: text(n?.body) }, threadId => {
      if (scope && backend.state.status === 'ready' && backend.state.cacheScope === scope) broadcast(IpcChannel.NoticeClicked, threadId)
    })
  })
  ipcMain.handle(IpcChannel.SetBadge, (_event, count: unknown) => {
    if (!Number.isInteger(count) || (count as number) < 0) throw new Error('expected a count')
    setBadge(count as number)
  })
  ipcMain.handle(IpcChannel.SaveFile, (event, name: unknown, content: unknown) => saveFile(event.sender, basename(text(name)), text(content)))
  ipcMain.handle(IpcChannel.RevealFile, (_event, path: unknown) => {
    shell.showItemInFolder(absolute(path))
  })
  ipcMain.handle(IpcChannel.ContextMenu, (event, items: unknown) => contextMenu(event.sender, menuItems(items)))
  ipcMain.handle(IpcChannel.SetColorScheme, (_event, scheme: unknown) => {
    if (!colorSchemes.includes(scheme as ColorScheme)) throw new Error('expected system, light or dark')
    nativeTheme.themeSource = scheme as ColorScheme
  })
  ipcMain.handle(IpcChannel.SetAppIcon, (_event, theme: unknown) => {
    if (!appThemes.includes(theme as AppTheme)) throw new Error(`expected one of: ${appThemes.join(', ')}`)
    setAppIcon(theme as AppTheme)
  })
  ipcMain.handle(IpcChannel.PlayBreakout, () => showBreakoutOverlay())
}

/** Writes text where the user chooses; undefined when they cancel. */
async function saveFile(sender: Electron.WebContents, name: string, content: string): Promise<string | undefined> {
  const opts: Electron.SaveDialogOptions = { defaultPath: join(app.getPath('documents'), name) }
  const win = BrowserWindow.fromWebContents(sender)
  const res = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts)
  if (res.canceled || !res.filePath) return undefined
  await writeFile(res.filePath, content)
  return res.filePath
}

function absolute(value: unknown): string {
  if (typeof value !== 'string' || !isAbsolute(value)) throw new Error('expected an absolute path')
  return value
}

function menuItems(items: unknown): ContextMenuItem[] {
  if (!Array.isArray(items) || !items.every((i) => typeof i?.id === 'string' && typeof i?.label === 'string')) {
    throw new Error('expected menu items with an id and a label')
  }
  return items as ContextMenuItem[]
}

/** Pops a menu up at the pointer in the window that asked. The menu's
 * callback can run before the chosen item's click, so the close waits a
 * moment before settling on no choice. */
function contextMenu(sender: WebContents, items: ContextMenuItem[]): Promise<string | undefined> {
  return new Promise((resolve) => {
    const menu = Menu.buildFromTemplate(items.map((i) => ({ label: i.label, click: () => resolve(i.id) })))
    menu.popup({ window: BrowserWindow.fromWebContents(sender) ?? undefined, callback: () => setTimeout(() => resolve(undefined), 100) })
  })
}
