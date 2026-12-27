import { app, BrowserWindow, session, WebContentsView, type Rectangle } from 'electron'
import { EventEmitter } from 'node:events'
import { join } from 'node:path'
import type { BrowserState, BrowserTab } from '../../shared/ipc'
import { isWebPage, START_PAGE } from './address'
import { asking, type Permissions } from './permissions'
import { type Size } from './playwright'
import { PARTITION, PANEL_SIZE, Refusal, address, hostOf } from './support'

/** How long a page waits for the person to answer a permission: no answer is
 * no, as a browser's notice that is left alone. */
const ASK_TIMEOUT = 60_000
/** A thread's tabs in order, and the one shown and acted in. thread
 * changes when a draft's thread takes them. */
interface Strip {
  thread: string
  tabs: WebContentsView[]
  active: WebContentsView | undefined
}

/** Emits 'state' (thread, BrowserState) as a thread's tabs change, 'used'
 * (thread) when the agent acts in one, 'visited' (url, title) when a tab
 * opens a page, its title '' until it names itself, 'titled' (url, title)
 * when it does, 'downloaded' (thread, BrowserDownload) when a page's
 * download ends, with where it went or that it did not finish, and
 * 'permission' (thread, BrowserPermission) when a page asks to use something
 * of the Mac, which the panel answers with answer(), and 'permissionClosed'
 * (thread, id) when that question is withdrawn unanswered. */
export class BrowserTabs extends EventEmitter {
  private strips = new Map<string, Strip>()
  /** The thread whose active tab the panel shows, and where. */
  private shown: { thread: string; bounds: Rectangle } | undefined
  /** Whether the tabs' session's downloads are watched. */
  private watching = false
  /** The panel's size when last shown: a tab off screen is laid out at it
   * while the agent acts there, as the person would see it. */
  private panel: Size = PANEL_SIZE
  /** The questions the panel is showing: its answer resolves the page's. */
  private readonly pending = new Map<number, { thread: string; answer(allow?: boolean): void }>()
  /** The number of the next question, which only names it. */
  private asked = 1
  /** Whether the tabs' session is told how to ask and where downloads go. */
  private configured = false

  constructor(private readonly permissions: Permissions) {
    super()
  }

  private readonly scopes = new Map<string, Map<string, Strip>>()
  private scope?: string
  private visit = 0
  private window?: BrowserWindow

  /** Park the previous identity's pages. A reconnect to it keeps its tabs. */
  setScope(key: string | undefined): void {
    if (this.scope === key) return
    this.hide()
    for (const question of this.pending.values()) question.answer()
    this.visit++
    this.scope = key
    this.strips = key ? this.scopes.get(key) ?? new Map() : new Map()
    if (key) this.scopes.set(key, this.strips)
  }

  requireScope(key: unknown): void {
    if (!this.scope || this.scope !== key) throw new Refusal('Browser profile changed')
  }

  /** Recheck after awaiting a page, before looking up the active tab again. */
  guardScope(): () => void {
    const visit = this.visit
    return () => {
      if (this.visit !== visit) throw new Refusal('Browser profile changed')
    }
  }

  strip(thread: string): Readonly<Strip> | undefined {
    return this.strips.get(thread)
  }

  state(thread: string): BrowserState {
    const strip = this.strips.get(thread)
    const tabs: BrowserTab[] = (strip?.tabs ?? []).map((v) => ({
      id: v.webContents.id,
      url: v.webContents.getURL(),
      title: v.webContents.getTitle(),
      loading: v.webContents.isLoading(),
    }))
    const wc = strip?.active?.webContents
    return {
      tabs,
      active: wc?.id,
      url: wc?.getURL() ?? '',
      title: wc?.getTitle() ?? '',
      loading: wc?.isLoading() ?? false,
      canGoBack: wc?.navigationHistory.canGoBack() ?? false,
      canGoForward: wc?.navigationHistory.canGoForward() ?? false,
    }
  }

  /** Shows a thread's active tab over its panel's area, in the window's
   * content, and hides every other; undefined hides it. */
  place(thread: string, bounds: Rectangle | undefined): void {
    if (bounds && bounds.width > 0 && bounds.height > 0) {
      const placed = inWindow(bounds)
      this.shown = { thread, bounds: placed }
      this.panel = { width: placed.width, height: placed.height }
    } else if (this.shown?.thread === thread) this.shown = undefined
    this.layAll()
  }

  /** Hides the tab on screen. The interface that showed it is loading
   * again, and will place its panel when it mounts. */
  hide(): void {
    this.shown = undefined
    this.layAll()
  }

  /** Loads an address in the active tab, opening one when there is none. */
  async open(thread: string, url: string): Promise<void> {
    const target = address(url)
    const view = this.strips.get(thread)?.active ?? this.newTab(thread)
    await load(view, target)
  }

  /** Opens an empty tab after the active one and makes it active. */
  newTab(thread: string): WebContentsView {
    const view = this.add(thread)
    this.changed(thread)
    return view
  }

  /** Opens a page in a new tab after the active one, made active. */
  async openTab(thread: string, url: string): Promise<void> {
    const target = address(url)
    await load(this.newTab(thread), target)
  }

  /** The browser opened: a thread with no tab yet starts at the start
   * page. A tab the agent opened is there already, as it opens it before
   * the panel shows. */
  async start(thread: string): Promise<void> {
    if (this.strips.get(thread)?.tabs.length) return
    await this.openTab(thread, START_PAGE)
  }

  select(thread: string, id: number): void {
    const strip = this.strips.get(thread)
    const view = strip?.tabs.find((v) => v.webContents.id === id)
    if (!strip || !view) return
    strip.active = view
    this.layAll()
    this.changed(thread)
  }

  close(thread: string, id: number): void {
    this.strips
      .get(thread)
      ?.tabs.find((v) => v.webContents.id === id)
      ?.webContents.close()
  }

  /** Closes every tab of a thread that is going away and forgets them: a
   * tab is a page kept running in the window, and an archived or deleted
   * thread will not be looked at again. */
  forget(thread: string): void {
    const strip = this.strips.get(thread)
    if (!strip) return
    // A question about a page that is going away is answered no.
    for (const [id, question] of this.pending) {
      if (question.thread !== thread) continue
      this.pending.delete(id)
      question.answer()
      this.emit('permissionClosed', thread, id)
    }
    this.strips.delete(thread)
    if (this.shown?.thread === thread) this.shown = undefined
    const win = BrowserWindow.getAllWindows()[0]
    for (const view of strip.tabs) {
      // The strip is gone, so the tab's 'destroyed' handler finds no owner
      // and leaves the view in the window: take it out here.
      if (win && !win.isDestroyed()) win.contentView.removeChildView(view)
      if (!view.webContents.isDestroyed()) view.webContents.close()
    }
    this.changed(thread)
  }

  back(thread: string): void {
    this.strips.get(thread)?.active?.webContents.navigationHistory.goBack()
  }

  forward(thread: string): void {
    this.strips.get(thread)?.active?.webContents.navigationHistory.goForward()
  }

  reload(thread: string): void {
    this.strips.get(thread)?.active?.webContents.reload()
  }

  /** Gives the tabs of one owner, a draft, to a thread: after any it has,
   * the draft's active one shown. */
  handOver(from: string, to: string): void {
    const strip = this.strips.get(from)
    if (!strip || from === to) return
    this.strips.delete(from)
    const kept = this.strips.get(to)
    if (kept) {
      kept.tabs.push(...strip.tabs)
      kept.active = strip.active ?? kept.active
    } else {
      strip.thread = to
      this.strips.set(to, strip)
    }
    if (this.shown?.thread === from) this.shown = { thread: to, bounds: this.shown.bounds }
    this.layAll()
    this.changed(from)
    this.changed(to)
  }

  /** The person's answer to a question about a page, as the panel sends it. */
  answer(id: number, allow: boolean): void {
    this.pending.get(id)?.answer(allow)
  }

  /** The thread's active tab with a page open in it. */
  tab(thread: string): Electron.WebContents {
    const wc = this.strips.get(thread)?.active?.webContents
    if (!wc || wc.isDestroyed() || !wc.getURL()) throw new Refusal('no page is open in this conversation; use navigate first')
    return wc
  }

  /** The size the thread's tab is laid out at while the agent acts in it,
   * when it is not the one on screen. */
  offscreen(thread: string): Size | undefined {
    return this.shown?.thread === thread ? undefined : this.panel
  }

  private changed(thread: string): void {
    this.emit('state', thread, this.state(thread))
  }

  /** Tells the tabs' session how a page's questions are answered, once. The
   * request handler is the only permission handler set: the check handler
   * grants a permission without asking, which is not what a browser does. */
  private configure(): void {
    if (this.configured) return
    this.configured = true
    const s = session.fromPartition(PARTITION)
    s.setUserAgent(chromeAgent(s.getUserAgent()))
    s.setPermissionRequestHandler((wc, permission, callback, details) => {
      // Every path answers once: a page whose question is dropped waits
      // forever on it.
      void this.permission(wc, permission, details.requestingUrl).then(callback, () => callback(false))
    })
  }

  /** Whether a page may use a permission: the person's answer for its site,
   * if they gave one, or their answer now. A question can only be shown about
   * the tab the panel shows, so a page elsewhere is refused; an answer kept
   * for its site needs no question and holds wherever the page is. */
  private async permission(wc: Electron.WebContents, permission: string, url: string): Promise<boolean> {
    const how = asking(permission)
    if (how === 'never') return false
    const host = hostOf(url || wc.getURL())
    if (!host) return false
    if (how === 'once') {
      // An answer that cannot be read is none, and the person is asked.
      const before = await this.permissions.answered(host, permission).catch(() => undefined)
      if (before !== undefined) return before
    }
    const strip = [...this.strips.values()].find((s) => s.tabs.some((v) => v.webContents === wc))
    const view = strip?.tabs.find((v) => v.webContents === wc)
    if (!strip || !view || strip.active !== view || this.shown?.thread !== strip.thread) return false
    const allow = await this.question(strip.thread, host, permission, how === 'once')
    if (allow === undefined) return false
    // Kept for next time, when it is a permission that is kept; a question
    // not kept is put again by the next page that asks.
    if (how === 'once') await this.permissions.answer(host, permission, allow).catch(() => {})
    return allow
  }

  /** Asks the person in the panel and answers with what they said: no answer
   * within the minute is no, as a notice left alone. */
  private question(thread: string, host: string, permission: string, keep: boolean): Promise<boolean | undefined> {
    const id = this.asked++
    return new Promise<boolean | undefined>((resolve) => {
      const answer = (allow?: boolean) => {
        clearTimeout(timer)
        this.pending.delete(id)
        resolve(allow)
      }
      const timer = setTimeout(() => {
        answer()
        this.emit('permissionClosed', thread, id)
      }, ASK_TIMEOUT)
      this.pending.set(id, { thread, answer })
      this.emit('permission', thread, { id, host, permission, keep })
    })
  }

  /** Watches the tabs' session for downloads, once: a page's download asks
   * where to save it, as a browser does, and the strip whose tab started it
   * hears where it went, or that it did not finish. */
  private watchDownloads(): void {
    if (this.watching) return
    this.watching = true
    session.fromPartition(PARTITION).on('will-download', (_event, item, wc) => {
      const strip = () => [...this.strips.values()].find((s) => s.tabs.some((v) => v.webContents === wc))
      const started = strip()
      const scope = this.scope
      item.setSaveDialogOptions({ defaultPath: join(app.getPath('downloads'), item.getFilename()) })
      item.once('done', (_done, state) => {
        if (state === 'cancelled' || this.scope !== scope) return
        const thread = (strip() ?? started)?.thread
        if (!thread) return
        const name = item.getFilename()
        this.emit('downloaded', thread, state === 'completed' ? { name, path: item.getSavePath() } : { name })
      })
    })
  }

  private layAll(): void {
    for (const [thread, strip] of this.strips) {
      for (const view of strip.tabs) {
        const on = this.shown?.thread === thread && strip.active === view
        // A page that is not shown is given no room at all, not only hidden:
        // a view hidden but still laid out has kept painting over the
        // conversation, at the place and size it was given last.
        view.setBounds(on ? this.shown!.bounds : { x: 0, y: 0, width: 0, height: 0 })
        view.setVisible(on)
      }
    }
  }

  /** A new tab in the app's window, after the thread's active one, made
   * active. */
  private add(thread: string): WebContentsView {
    const win = BrowserWindow.getAllWindows()[0]
    if (!this.scope) throw new Refusal('no active profile')
    if (!win) throw new Refusal('the app window is closed, so the browser cannot be used')
    this.configure()
    if (this.window !== win) {
      this.window = win
      win.once('closed', () => {
        this.window = undefined
        this.shown = undefined
        for (const question of this.pending.values()) question.answer()
        for (const strips of this.scopes.values()) {
          const tabs = [...strips.values()].flatMap((strip) => strip.tabs)
          strips.clear()
          for (const view of tabs) {
            if (!view.webContents.isDestroyed()) view.webContents.close()
          }
        }
      })
    }
    let strip = this.strips.get(thread)
    if (!strip) {
      const created: Strip = { thread, tabs: [], active: undefined }
      strip = created
      this.strips.set(thread, created)
    }
    const view = new WebContentsView({ webPreferences: { partition: PARTITION, sandbox: true, contextIsolation: true, nodeIntegration: false } })
    // The strip the tab is in now: a draft's moves to its thread.
    const strips = this.strips
    const owner = () => [...strips.values()].find((s) => s.tabs.includes(view))
    win.contentView.addChildView(view)
    const at = strip.active ? strip.tabs.indexOf(strip.active) + 1 : strip.tabs.length
    strip.tabs.splice(at, 0, view)
    strip.active = view
    this.layAll()
    const wc = view.webContents
    // A link that opens a window opens in a new tab.
    wc.setWindowOpenHandler(({ url }) => {
      const now = owner()
      if (now && strips === this.strips && isWebPage(url)) void this.openTab(now.thread, url)
      return { action: 'deny' }
    })
    for (const event of ['did-navigate', 'did-navigate-in-page', 'page-title-updated', 'did-start-loading', 'did-stop-loading'] as const) {
      wc.on(event as 'did-stop-loading', () => {
        const now = owner()
        if (now && strips === this.strips) this.changed(now.thread)
      })
    }
    // A visit is the tab arriving at another address: reloading, or a page
    // rewriting its own address as it is, is none.
    let last = ''
    const arrived = (url: string, title: string) => {
      if (url === last) return
      last = url
      this.emit('visited', url, title)
    }
    wc.on('did-navigate', (_event, url) => arrived(url, ''))
    wc.on('did-navigate-in-page', (_event, url, isMainFrame) => isMainFrame && arrived(url, named(wc)))
    wc.on('page-title-updated', (_event, title, explicitSet) => explicitSet && this.emit('titled', wc.getURL(), title))
    // A download asks where to save it, and the panel hears where it went.
    // Cancelling the dialog in it is the person's answer, not a failure.
    this.watchDownloads()
    // Closed from the panel, or by the page itself.
    wc.once('destroyed', () => {
      const now = owner()
      if (!now) return
      const i = now.tabs.indexOf(view)
      now.tabs.splice(i, 1)
      if (!win.isDestroyed()) win.contentView.removeChildView(view)
      if (now.active === view) now.active = now.tabs[Math.min(i, now.tabs.length - 1)]
      if (strips !== this.strips) return
      this.layAll()
      this.changed(now.thread)
    })
    return view
  }
}

/** The page's bounds in the window's own coordinates. The interface measures
 * in its pixels, and a zoomed interface's pixel is worth more than the
 * window's: placed as they come, the page sits too small and too far left. */
function inWindow(r: Rectangle): Rectangle {
  const zoom = BrowserWindow.getAllWindows()[0]?.webContents.getZoomFactor() ?? 1
  if (zoom === 1) return r
  return { x: Math.round(r.x * zoom), y: Math.round(r.y * zoom), width: Math.round(r.width * zoom), height: Math.round(r.height * zoom) }
}

/** The agent Chromium gives, without the app's and Electron's own tokens:
 * sites such as Google's sign-in turn away an agent that names an embedded
 * browser, and this one is the person's to sign in with. */
function chromeAgent(agent: string): string {
  return agent.replace(new RegExp(` (Electron|${app.getName()})/\\S+`, 'g'), '')
}

/** The page's own title; '' when it has none and the address stands in. */
function named(wc: Electron.WebContents): string {
  const title = wc.getTitle()
  return title === wc.getURL() ? '' : title
}

async function load(view: WebContentsView, url: string): Promise<void> {
  await view.webContents.loadURL(url).catch(() => {
    // A failed load shows its error page; the state says where it is.
  })
}
