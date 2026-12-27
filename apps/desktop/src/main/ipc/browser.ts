import { ipcMain } from 'electron'
import { errorMessage } from '@ollupi/client'
import { IpcChannel, type BrowserBounds, type BrowserDownload, type BrowserFile, type BrowserOutcome, type BrowserPermission, type BrowserState } from '../../shared/ipc'
import { broadcast } from '../window'
import { START_PAGE, typedPage } from '../browser/address'
import type { Bookmarks } from '../browser/bookmarks'
import type { BrowserTabs } from '../browser/tabs'
import { Refusal } from '../browser/support'
import { BrowserAutomation } from '../browser/automation'
import type { History } from '../browser/history'
import { suggest } from '../browser/suggest'
import { text, argumentsOf } from './validation'

export function registerBrowser(browser: BrowserTabs, bookmarks: Bookmarks, history: History): void {
  const automation = new BrowserAutomation(browser)
  ipcMain.handle(IpcChannel.BrowserState, (_event, thread: unknown) => browser.state(text(thread)))
  ipcMain.handle(IpcChannel.BrowserPlace, (_event, thread: unknown, bounds: unknown) => browser.place(text(thread), validBounds(bounds)))
  ipcMain.handle(IpcChannel.BrowserOpen, (_event, thread: unknown, url: unknown) => browser.open(text(thread), typedPage(text(url))))
  ipcMain.handle(IpcChannel.BrowserNewTab, (_event, thread: unknown) => browser.openTab(text(thread), START_PAGE))
  ipcMain.handle(IpcChannel.BrowserStart, (_event, thread: unknown) => browser.start(text(thread)))
  ipcMain.handle(IpcChannel.BrowserSelectTab, (_event, thread: unknown, id: unknown) => browser.select(text(thread), tabId(id)))
  ipcMain.handle(IpcChannel.BrowserCloseTab, (_event, thread: unknown, id: unknown) => browser.close(text(thread), tabId(id)))
  ipcMain.handle(IpcChannel.BrowserForget, (_event, thread: unknown) => browser.forget(text(thread)))
  ipcMain.handle(IpcChannel.BrowserHandOver, (_event, scope: unknown, from: unknown, to: unknown) => {
    browser.requireScope(scope)
    browser.handOver(text(from), text(to))
  })
  // The agent's browser tools, as the window hands their calls over: an
  // action that cannot be done is the agent's to read, not a failure here.
  ipcMain.handle(IpcChannel.BrowserDescribe, (_event, scope: unknown, thread: unknown, action: unknown, args: unknown) => {
    try {
      browser.requireScope(scope)
      return automation.describe(text(thread), text(action), argumentsOf(args))
    } catch (err) {
      if (err instanceof Refusal) return { refused: err.message }
      throw err
    }
  })
  ipcMain.handle(IpcChannel.BrowserAct, async (_event, scope: unknown, thread: unknown, action: unknown, args: unknown, match: unknown, files: unknown): Promise<BrowserOutcome> => {
    try {
      browser.requireScope(scope)
      const check = browser.guardScope()
      const done = await automation.act(text(thread), text(action), argumentsOf(args), match === undefined ? undefined : text(match), browserFiles(files))
      check()
      return { ok: true, ...done }
    } catch (err) {
      return { ok: false, refused: err instanceof Refusal ? err.message : errorMessage(err) }
    }
  })
  ipcMain.handle(IpcChannel.BookmarksList, () => bookmarks.list())
  ipcMain.handle(IpcChannel.BookmarksAdd, (_event, url: unknown, title: unknown) => bookmarks.add(text(url), text(title)))
  ipcMain.handle(IpcChannel.BookmarksRemove, (_event, url: unknown) => bookmarks.remove(text(url)))
  ipcMain.handle(IpcChannel.HistoryCount, () => history.count())
  ipcMain.handle(IpcChannel.HistoryList, (_event, filter: unknown) => history.list(typeof filter === 'string' ? filter : ''))
  ipcMain.handle(IpcChannel.HistoryRemove, (_event, url: unknown) => history.remove(text(url)))
  ipcMain.handle(IpcChannel.HistoryClear, () => history.clear())
  ipcMain.handle(IpcChannel.BrowserSuggest, async (_event, query: unknown) => {
    const [visited, kept] = await Promise.all([history.entries(), bookmarks.list()])
    return suggest(text(query), visited, [...kept.own, ...kept.chrome.flatMap((c) => c.bookmarks)])
  })
  ipcMain.handle(IpcChannel.BrowserBack, (_event, thread: unknown) => browser.back(text(thread)))
  ipcMain.handle(IpcChannel.BrowserForward, (_event, thread: unknown) => browser.forward(text(thread)))
  ipcMain.handle(IpcChannel.BrowserReload, (_event, thread: unknown) => browser.reload(text(thread)))
  ipcMain.handle(IpcChannel.BrowserPermissionAnswer, (_event, id: unknown, allow: unknown) => browser.answer(askId(id), allow === true))
  browser.on('state', (thread: string, state: BrowserState) => broadcast(IpcChannel.BrowserChanged, thread, state))
  browser.on('used', (thread: string) => broadcast(IpcChannel.BrowserUsed, thread))
  browser.on('downloaded', (thread: string, download: BrowserDownload) => broadcast(IpcChannel.BrowserDownloaded, thread, download))
  browser.on('permission', (thread: string, permission: BrowserPermission) => broadcast(IpcChannel.BrowserPermissionAsked, thread, permission))
  browser.on('permissionClosed', (thread: string, id: number) => broadcast(IpcChannel.BrowserPermissionClosed, thread, id))
}

function validBounds(value: unknown): BrowserBounds | undefined {
  if (value === undefined || value === null) return undefined
  const b = value as BrowserBounds
  const whole = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0
  if (!whole(b.x) || !whole(b.y) || !whole(b.width) || !whole(b.height)) throw new Error('expected bounds')
  return { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }
}

function tabId(value: unknown): number {
  if (!Number.isInteger(value)) throw new Error('expected a tab id')
  return value as number
}

/** The id of a page's question, as the panel answers it. */
function askId(value: unknown): number {
  if (!Number.isInteger(value)) throw new Error('expected a question id')
  return value as number
}

function browserFiles(value: unknown): BrowserFile[] {
  if (!Array.isArray(value)) throw new Error('expected files')
  return value.map((f: Partial<BrowserFile> | null) => ({ name: text(f?.name), mimeType: text(f?.mimeType), data: text(f?.data) }))
}
