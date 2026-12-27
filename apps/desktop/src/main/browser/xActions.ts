import { errorMessage } from '@ollupi/client'
import { nativeImage, session } from 'electron'
import { START_PAGE } from './address'
import { isTimeline, readPhoto, readPhotoDetail, readTimeline } from './xFeed'
import { Pages } from './playwright'
import { PARTITION, LOAD_TIMEOUT, PANEL_SIZE, Refusal, type Done, text } from './support'
import type { BrowserTabs } from './tabs'

export class XActions {
  constructor(private readonly tabs: BrowserTabs, private readonly pages: Pages) {}

  // Preserve a manually opened timeline on first use and a slow one on retry.
  // After a successful scan the next home action should fetch a fresh timeline.
  private readonly feedAuthors = new WeakMap<Electron.WebContents, Map<string, string>>()
  private readonly refreshHomeAt = new WeakMap<Electron.WebContents, number>()

  async act(thread: string, action: 'x_feed' | 'x_photo', args: Record<string, unknown>): Promise<Done> {
    const check = this.tabs.guardScope()
    this.tabs.emit('used', thread)
    const home = action === 'x_feed' && args.action === 'home'
    const wc = home ? this.homeTab(thread) : this.tabs.tab(thread)
    try {
      const refreshAt = this.refreshHomeAt.get(wc)
      if (home && (!isTimeline(wc.getURL()) || (refreshAt !== undefined && Date.now() >= refreshAt))) {
        await wc.loadURL('https://x.com/home')
      }
      check()
      if (wc !== this.tabs.tab(thread)) throw new Refusal('The active tab changed. Return to X Home before scanning.')
      return await this.pages.act(wc, this.tabs.offscreen(thread), async (page): Promise<Done> => {
        if (action === 'x_feed') {
          const posts = await readTimeline(page, args.action === 'next')
          const authors = this.feedAuthors.get(wc) ?? new Map<string, string>()
          for (const post of posts) authors.set(post.id, post.author)
          while (authors.size > 180) authors.delete(authors.keys().next().value!)
          this.feedAuthors.set(wc, authors)
          this.refreshHomeAt.set(wc, 0)
          return { text: JSON.stringify(posts) }
        }
        const id = text(args, 'id')
        const index = Number(args.index)
        const jpeg = await readPhoto(page, id, index, loadXMedia).catch(async err => {
          check()
          const author = this.feedAuthors.get(wc)?.get(id)
          if (!author || !/^\w{1,15}$/.test(author) || !/^\d{1,22}$/.test(id) ||
              !Number.isInteger(index) || index < 1 || index > 4 || wc !== this.tabs.tab(thread) || !isTimeline(wc.getURL())) throw err
          // Do not lose Home, its scroll position or a user's existing tab.
          const detail = this.tabs.newTab(thread)
          this.tabs.select(thread, wc.id)
          try {
            const url = `https://x.com/${author}/status/${id}/photo/${index}`
            await Promise.race([
              detail.webContents.loadURL(url),
              new Promise((_, reject) => setTimeout(() => reject(new Error('X photo page timed out.')), LOAD_TIMEOUT)),
            ])
            return await this.pages.act(detail.webContents, PANEL_SIZE, viewer => readPhotoDetail(viewer, id, index, loadXMedia))
          } finally {
            if (!detail.webContents.isDestroyed()) detail.webContents.close()
          }
        })
        return { text: 'Photo ' + args.index + ' from X post ' + id, files: [{ name: 'x-' + id + '-' + args.index + '.jpg', mimeType: 'image/jpeg', data: jpeg.toString('base64') }] }
      })
    } catch (err) {
      if (home && !wc.isDestroyed() && isTimeline(wc.getURL())) this.refreshHomeAt.set(wc, Date.now() + 60_000)
      throw new Refusal(errorMessage(err), { cause: err })
    }
  }

  /** Keep a post opened alongside Home intact, even on the next scheduled scan. */
  private homeTab(thread: string): Electron.WebContents {
    const strip = this.tabs.strip(thread)
    const active = strip?.active?.webContents
    if (active && isTimeline(active.getURL())) return active
    const existing = strip?.tabs.find(v => isTimeline(v.webContents.getURL()))
    if (existing) {
      this.tabs.select(thread, existing.webContents.id)
      return existing.webContents
    }
    if (active && (!active.getURL() || active.getURL() === START_PAGE)) return active
    return this.tabs.newTab(thread).webContents
  }

}

// Fetch only a browser-verified public X image, without account cookies or
// redirects. Preserve the complete image instead of a cropped grid thumbnail.
// Background tabs may have no compositor frames for screenshots.
async function loadXMedia(src: string): Promise<Buffer> {
  const url = new URL(src)
  if (url.origin !== 'https://pbs.twimg.com' || !url.pathname.startsWith('/media/') || url.username || url.password) {
    throw new Error('Not an X media image.')
  }
  if (url.searchParams.has('name')) url.searchParams.set('name', 'large')
  const response = await session.fromPartition(PARTITION).fetch(url.href, {
    credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(6000),
  })
  const limit = 12 * 1024 * 1024
  if (!response.ok || !response.body || !/^image\/(jpeg|png|webp)\b/i.test(response.headers.get('content-type') ?? '')) {
    throw new Error('X did not return an image.')
  }
  const reader = response.body.getReader()
  const parts: Buffer[] = []
  let bytes = 0
  for (;;) {
    const chunk = await reader.read()
    if (chunk.done) break
    bytes += chunk.value.byteLength
    if (bytes > limit) {
      await reader.cancel()
      throw new Error('X photo exceeds the image size limit.')
    }
    parts.push(Buffer.from(chunk.value))
  }
  let image = nativeImage.createFromBuffer(Buffer.concat(parts))
  if (image.isEmpty()) throw new Error('Cannot decode X photo.')
  const { width, height } = image.getSize()
  if (Math.max(width, height) > 2048) image = image.resize(width > height ? { width: 2048 } : { height: 2048 })
  return image.toJPEG(90)
}
