import { once } from 'node:events'
import { Pages, playwright } from './playwright'
import { LOAD_TIMEOUT, Refusal } from './support'
import type { BrowserTabs } from './tabs'

/** About 10k tokens of page: a snapshot longer than this is read by pages. */
const SNAPSHOT_PAGE = 40_000

export class Snapshots {
  constructor(private readonly tabs: BrowserTabs, private readonly pages: Pages) {}

  /** Each tab's latest snapshot, in the pages it is read by. */
  private readonly snapshots = new WeakMap<Electron.WebContents, string[]>()

  /** The thread's active tab as text: a new snapshot, or a page of the
   * latest one by its number. Every page of a snapshot gives refs that work
   * until the next one. */
  async read(thread: string, n?: number): Promise<string> {
    if (n !== undefined) {
      const wc = this.tabs.tab(thread)
      const pages = this.snapshots.get(wc)
      if (!pages) throw new Refusal('there is no snapshot of this page yet; take one without page')
      if (n > pages.length) throw new Refusal(`the snapshot has ${pages.length} page${pages.length === 1 ? '' : 's'}`)
      return shown(wc, pages, n)
    }
    const check = this.tabs.guardScope()
    await this.opening(thread)
    check()
    const wc = this.tabs.tab(thread)
    const { errors } = await playwright()
    check()
    const snapshot = await this.pages.act(wc, this.tabs.offscreen(thread), async (page) => {
      try {
        await page.waitForLoadState('load', { timeout: LOAD_TIMEOUT })
      } catch (err) {
        // A page still loading is read as far as it has come.
        if (!(err instanceof errors.TimeoutError)) throw err
      }
      return page.ariaSnapshot({ mode: 'ai' })
    })
    const pages = paged(snapshot, SNAPSHOT_PAGE)
    this.snapshots.set(wc, pages)
    return shown(wc, pages, 1)
  }

  /** An element as the latest snapshot names it, as the agent saw it:
   * its role and name. Asking the page instead would take a snapshot of
   * the element, and a snapshot gives the page new refs. */
  element(wc: Electron.WebContents, r: string): string {
    const line = this.snapshots
      .get(wc)
      ?.flatMap((page) => page.split('\n'))
      .find((l) => l.includes(`[ref=${r}]`))
    if (!line) throw new Refusal(`no element ${r} in the latest snapshot; take a new snapshot`)
    // A snapshot's line: - role "name" [attributes]: text
    const [, role = 'element', name] = /^\s*- ([\w-]+)(?: "((?:[^"\\]|\\.)*)")?/.exec(line) ?? []
    return name ? `${role} "${name}"` : role
  }

  /** Waits for the thread's active tab to have its first page, when a
   * link has just opened it: the tab is there before its page is. */
  private async opening(thread: string): Promise<void> {
    const wc = this.tabs.strip(thread)?.active?.webContents
    if (!wc || wc.isDestroyed() || wc.getURL() || !wc.isLoading()) return
    try {
      await once(wc, 'did-stop-loading', { signal: AbortSignal.timeout(LOAD_TIMEOUT) })
    } catch (err) {
      // Still opening: tab() says there is no page yet.
      if (!(err instanceof Error && err.name === 'AbortError')) throw err
    }
  }
}

/** A snapshot cut into pages of at most size characters, at line ends
 * where it can be. */
export function paged(snapshot: string, size: number): string[] {
  const pages: string[] = []
  let page = ''
  for (const line of snapshot.split('\n')) {
    for (let at = 0; at < Math.max(line.length, 1); at += size) {
      const piece = line.slice(at, at + size)
      if (page && page.length + 1 + piece.length > size) {
        pages.push(page)
        page = ''
      }
      page = page ? `${page}\n${piece}` : piece
    }
  }
  pages.push(page)
  return pages
}

/** A page of a tab's snapshot, under the tab's title and address. */
function shown(wc: Electron.WebContents, pages: string[], n: number): string {
  const body = pages[n - 1] || '(the page shows nothing)'
  const more = n < pages.length ? `; snapshot with page ${n + 1} reads on` : ''
  const of = pages.length > 1 ? `\n\n[page ${n} of ${pages.length} of this snapshot${more}]` : ''
  return `${wc.getTitle()}\n${wc.getURL()}\n\n${body}${of}`
}
