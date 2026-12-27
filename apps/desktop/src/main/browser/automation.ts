import { errorMessage } from '@ollupi/client'
import { basename } from 'node:path'
import type { Locator, Page } from 'playwright-core'
import { describedAction } from '../../shared/browserTools'
import type { BrowserDescription, BrowserFile } from '../../shared/ipc'
import { checkTimeline } from './xFeed'
import { Pages } from './playwright'
import { Refusal, type Done, address, hostOf, text } from './support'
import type { BrowserTabs } from './tabs'
import { Snapshots } from './snapshots'
import { XActions } from './xActions'
import { pasted, blocks, type Paste } from './paste'

export class BrowserAutomation {
  private readonly pages = new Pages()
  private readonly snapshots: Snapshots
  private readonly x: XActions

  constructor(private readonly tabs: BrowserTabs) {
    this.snapshots = new Snapshots(tabs, this.pages)
    this.x = new XActions(tabs, this.pages)
  }

  /** What an action would do in the thread's active tab. */
  describe(thread: string, action: string, args: Record<string, unknown>): BrowserDescription {
    if (action === 'navigate' || action === 'open') {
      const url = address(text(args, 'url'))
      return { host: new URL(url).host, text: action === 'open' ? `Open ${url} in a new tab` : `Open ${url}` }
    }
    if (action === 'x_feed' || action === 'x_photo') {
      if (action !== 'x_feed' || args.action !== 'home') checkTimeline(this.tabs.tab(thread).getURL())
      return { host: 'x.com', text: action === 'x_photo' ? 'View a post photo on x.com' : 'Read your home timeline on x.com' }
    }
    const wc = this.tabs.tab(thread)
    const host = new URL(wc.getURL()).host
    switch (action) {
      case 'click':
        return { host, text: `Click ${this.snapshots.element(wc, ref(args))} on ${host}` }
      case 'type': {
        const typed = typeof args.text === 'string' ? args.text : ''
        const enter = args.submit === true ? ' and press Enter' : ''
        return { host, text: `Type "${typed}" into ${this.snapshots.element(wc, ref(args))}${enter} on ${host}` }
      }
      case 'press_key':
        return { host, text: `Press ${text(args, 'key')} on ${host}` }
      case 'paste': {
        const pasted = typeof args.text === 'string' ? args.text : ''
        const into = args.ref === undefined ? 'the focused field' : this.snapshots.element(wc, ref(args))
        const kind = typeof args.html === 'string' && args.html ? 'rich text' : 'text'
        return { host, text: `Paste ${kind} "${excerpt(pasted)}" into ${into} on ${host}` }
      }
      case 'upload': {
        const files = uploadFiles(args)
        const into = args.ref === undefined ? "the page's file input" : this.snapshots.element(wc, ref(args))
        const what = files.length === 1 ? files[0] : `${files.length} files`
        return { host, text: `Upload ${what} into ${into} on ${host}` }
      }
      case 'scroll':
        return { host, text: 'Scroll ' + (args.direction === 'up' ? 'up' : 'down') + ' on ' + host }
      case 'screenshot':
        return { host, text: `Take a picture of ${host}` }
      case 'back':
        if (!wc.navigationHistory.canGoBack()) throw new Refusal('there is no earlier page in this tab')
        return { host, text: `Go back from ${host}` }
      default:
        throw new Refusal(`${action} acts on no site`)
    }
  }

  /** Does an action in the thread's active tab, and answers with the page
   * as it then is: a link that opens a tab leaves the agent in it. match is
   * the host a described action was judged by: the tab must still be on it.
   * files are an upload's. */
  async act(thread: string, action: string, args: Record<string, unknown>, match: string | undefined, files: BrowserFile[]): Promise<Done> {
    if (describedAction(action)) {
      const host = this.describe(thread, action, args).host
      if (match !== undefined && host !== match) {
        throw new Refusal(`the tab is on ${host || 'no site'} now, not ${match}, where this was approved; look at the page again before acting`)
      }
    }
    if (action === 'x_feed' || action === 'x_photo') return this.x.act(thread, action, args)
    if (action === 'screenshot') return this.screenshot(thread, args.full === true)
    return { text: await this.call(thread, action, args, files) }
  }

  private async screenshot(thread: string, full: boolean): Promise<Done> {
    this.tabs.emit('used', thread)
    const wc = this.tabs.tab(thread)
    const png = await this.pages.act(wc, this.tabs.offscreen(thread), (page) => page.screenshot({ fullPage: full, animations: 'disabled' }))
    const host = hostOf(wc.getURL())
    const name = `${host.replace(/[^A-Za-z0-9.-]/g, '_') || 'page'}-${new Date().toISOString().replace(/[:.]/g, '-')}.png`
    return {
      text: `A ${pngSize(png)} picture of ${host}. A snapshot is how its text is read.`,
      files: [{ name, mimeType: 'image/png', data: png.toString('base64') }],
    }
  }

  private async call(thread: string, action: string, args: Record<string, unknown>, given: BrowserFile[]): Promise<string> {
    const check = this.tabs.guardScope()
    this.tabs.emit('used', thread)
    switch (action) {
      case 'navigate':
        await this.tabs.open(thread, text(args, 'url'))
        break
      case 'open':
        await this.tabs.openTab(thread, text(args, 'url'))
        break
      case 'tabs':
        return this.list(thread, args)
      case 'snapshot':
        return this.snapshots.read(thread, pageNumber(args))
      case 'click': {
        const r = ref(args)
        await this.perform(thread, async (page) => (await located(page, r)).click())
        break
      }
      case 'type': {
        const r = ref(args)
        const typed = args.text
        if (typeof typed !== 'string') throw new Refusal('text is required')
        await this.perform(thread, async (page) => {
          const field = await located(page, r)
          // An editable takes keys, not a value: fill puts the whole text in as
          // one run, folds its newlines into spaces, and cannot empty it.
          if (await field.evaluate((el) => (el as HTMLElement).isContentEditable)) {
            await field.click()
            await page.keyboard.press('ControlOrMeta+A')
            await page.keyboard.press('Delete')
            await page.keyboard.insertText(typed)
          } else {
            await field.fill(typed)
          }
          if (args.submit === true) await field.press('Enter')
        })
        break
      }
      case 'press_key': {
        const key = text(args, 'key')
        await this.perform(thread, (page) => page.keyboard.press(key))
        break
      }
      case 'paste': {
        const value = args.text
        if (typeof value !== 'string' || !value) throw new Refusal('text is required')
        const html = args.html === undefined ? undefined : htmlOf(args)
        const r = args.ref === undefined ? undefined : ref(args)
        let put: Paste = { chars: value.length, blocks: blocks(value) }
        await this.perform(thread, async (page) => {
          const field = r ? await located(page, r) : page.locator(':focus')
          const handle = await field.elementHandle()
          if (!handle) throw new Refusal('there is no field to paste into; click it first')
          put = await pasted(page, handle, value, html)
        })
        check()
        if (reads(args, action)) break
        const wc = this.tabs.tab(thread)
        const into = r === undefined ? 'the focused field' : this.snapshots.element(wc, r)
        return `Pasted ${put.chars.toLocaleString('en-US')} characters in ${put.blocks} block${put.blocks === 1 ? '' : 's'} into ${into} on ${hostOf(wc.getURL())}. The page was not read back; browser_snapshot reads it.`
      }
      case 'upload': {
        uploadFiles(args)
        if (given.length === 0) throw new Refusal('the files were not handed over')
        const files = given.map((f) => ({ name: basename(f.name), mimeType: f.mimeType, buffer: Buffer.from(f.data, 'base64') }))
        const r = args.ref === undefined ? undefined : ref(args)
        await this.perform(thread, async (page) => {
          const input = r ? await located(page, r) : page.locator('input[type=file]').first()
          if (r === undefined && (await input.count()) === 0) throw new Refusal("the page has no file input; name the input's ref")
          await input.setInputFiles(files)
        })
        break
      }
      case 'scroll':
        await this.perform(thread, (page) => scroll(page, args.direction === 'up'))
        break
      case 'back':
        // The page that comes back is waited for as any page is, by read.
        await this.perform(thread, (page) => page.goBack({ waitUntil: 'commit' }))
        break
      default:
        throw new Refusal(`no action named ${action}`)
    }
    check()
    if (!reads(args, action)) return this.done(thread, action, args)
    return this.snapshots.read(thread)
  }

  /** What an action did, for a call that asked not to read the page back. */
  private done(thread: string, action: string, args: Record<string, unknown>): string {
    const said = this.describe(thread, action, args).text
    return `${said}. The page was not read back; browser_snapshot reads it.`
  }

  /** A thread's tabs, and with select, the one actions act in from now on.
   * Answered as text, as no page has to be read for it. */
  private list(thread: string, args: Record<string, unknown>): string {
    const strip = this.tabs.strip(thread)
    if (!strip?.tabs.length) throw new Refusal('this conversation has no tab open; navigate or open a page first')
    if (args.select !== undefined) {
      if (!Number.isInteger(args.select) || (args.select as number) < 1) throw new Refusal('select is a tab number from 1')
      const n = args.select as number
      const view = strip.tabs[n - 1]
      if (!view) throw new Refusal(strip.tabs.length === 1 ? 'there is 1 tab' : `there are ${strip.tabs.length} tabs`)
      this.tabs.select(thread, view.webContents.id)
    }
    const rows = strip.tabs.map((v, i) => {
      const wc = v.webContents
      const active = v === strip.active ? ' (the one actions act in)' : ''
      return `${i + 1}. ${wc.getTitle() || '(no title)'} — ${wc.getURL()}${active}`
    })
    return `${strip.tabs.length} tab${strip.tabs.length === 1 ? '' : 's'} in this conversation:\n${rows.join('\n')}`
  }

  /** Does an action in the thread's active tab. What goes wrong on the
   * page, such as a stale ref or an element that never becomes ready, is
   * the agent's to read. */
  private async perform(thread: string, action: (page: Page) => Promise<unknown>): Promise<void> {
    await this.pages.act(this.tabs.tab(thread), this.tabs.offscreen(thread), (page) =>
      action(page).catch((err: unknown) => {
        if (err instanceof Refusal) throw err
        throw new Refusal(told(errorMessage(err)), { cause: err })
      }),
    )
  }
}

/** The element a ref names, if the page has it: a ref of an earlier
 * snapshot names nothing, and Playwright would wait its whole timeout for
 * it to appear. */
async function located(page: Page, r: string): Promise<Locator> {
  const element = page.getByRef(r)
  if ((await element.count()) === 0) throw new Refusal(`no element ${r} on the page now; take a new snapshot`)
  return element
}

/** Whether a call reads the page back after acting. A paste leaves the page
 * around the field as it was, so it answers with what it did unless asked.
 * snapshot=false keeps any call from reading the page back: a run of edits
 * costs one snapshot at the end instead of one per call. */
export function reads(args: Record<string, unknown>, action: string): boolean {
  if (typeof args.snapshot === 'boolean') return args.snapshot
  return action !== 'paste'
}

/** The markup a paste carries, if it carries one. */
function htmlOf(args: Record<string, unknown>): string {
  const html = args.html
  if (typeof html !== 'string' || !html) throw new Refusal('html is the text as markup')
  return html
}

/** The files an upload names, as paths in the conversation's environment,
 * which the server reads and hands over. */
function uploadFiles(args: Record<string, unknown>): string[] {
  const given = args.files
  if (!Array.isArray(given) || given.length === 0 || given.some((f) => typeof f !== 'string' || !f)) {
    throw new Refusal('files is a list of paths, at least one')
  }
  return given as string[]
}

/** A PNG's size, from its header. */
function pngSize(png: Buffer): string {
  return `${png.readUInt32BE(16)}×${png.readUInt32BE(20)}`
}

function excerpt(text: string, length = 80): string {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length > length ? `${line.slice(0, length)}…` : line
}

/** What went wrong in an action, for the agent: Playwright's message and
 * the start of its call log, which says what it waited for. */
function told(message: string): string {
  const lines = message.split('\n')
  return lines.length > 12 ? [...lines.slice(0, 12), '…'].join('\n') : message
}

/** Scrolls what is under the middle of the page by most of a screen, as a
 * wheel does: a list that scrolls on its own scrolls, not only the page. */
async function scroll(page: Page, up: boolean): Promise<void> {
  const [width, height] = (await page.evaluate('[innerWidth, innerHeight]')) as [number, number]
  await page.mouse.move(width / 2, height / 2)
  await page.mouse.wheel(0, Math.round(height * 0.8) * (up ? -1 : 1))
}

/** The page of the latest snapshot asked for, if one is. */
function pageNumber(args: Record<string, unknown>): number | undefined {
  if (args.page === undefined) return undefined
  if (!Number.isInteger(args.page) || (args.page as number) < 1) throw new Refusal('page is a number from 1')
  return args.page as number
}


/** Refs are the snapshot's own: e1, e2 and so on, f1e3 in a frame. */
function ref(args: Record<string, unknown>): string {
  const r = text(args, 'ref')
  if (!/^(f\d+)?e\d+$/.test(r)) throw new Refusal(`${r} is not a ref from a snapshot`)
  return r
}
