import { Button, cn, IconButton, Input, Loader } from '@ollupi/ui'
import { History, Star, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Bookmark, BookmarkList, Suggestions, Visit } from '../../../../shared/ipc'
import { clearHistory, removeBookmark, removeVisit } from '../../domains/browser'
import { useLocale, useT } from '../../i18n'
import { clockTime } from '../../i18n/format'
import { desktop } from '../../platform/desktop'

/** The person's bookmarks, then each Chrome profile's, under a filter; a
 * click opens one in the tab shown. Chrome's are read when the list opens. */
export function Bookmarks({ onOpen, onClose, onChanged }: { onOpen(url: string): void; onClose(): void; onChanged(own: Bookmark[]): void }) {
  const t = useT().conversation.browser
  const [list, setList] = useState<BookmarkList>()
  const [filter, setFilter] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    void desktop.browser.bookmarks.list().then(setList, () => setFailed(true))
  }, [])

  const words = filter.trim().toLowerCase()
  const matches = (b: Bookmark & { folder?: string }) => !words || `${b.title} ${b.url} ${b.folder ?? ''}`.toLowerCase().includes(words)
  const own = list?.own.filter(matches) ?? []
  const chrome = (list?.chrome ?? []).map((c) => ({ ...c, bookmarks: c.bookmarks.filter(matches) })).filter((c) => c.bookmarks.length)

  return (
    <Dropdown onClose={onClose}>
      <div className="border-b border-line p-2">
        <Input autoFocus aria-label={t.filterBookmarks} placeholder={t.filterBookmarks} value={filter} onChange={(e) => setFilter(e.target.value)} />
      </div>
      <div className="overflow-y-auto py-1">
        {!list ? <ListStatus failed={failed} /> : own.length === 0 && chrome.length === 0 ? (
          <p className="px-3 py-4 text-center text-small text-fg-subtle">{words ? t.noBookmarkMatch : t.noBookmarks}</p>
        ) : (
          <>
            {own.length > 0 && <Group label={t.myBookmarks} />}
            {own.map((b) => (
              <Row
                key={b.url}
                url={b.url}
                title={b.title}
                detail={host(b.url)}
                onOpen={onOpen}
                removeLabel={t.unbookmark}
                onRemove={async () => {
                  const next = await removeBookmark(b.url)
                  if (!next) return
                  onChanged(next)
                  setList((l) => l && { ...l, own: next })
                }}
              />
            ))}
            {chrome.map((c) => (
              <div key={c.profile}>
                <Group label={t.chromeBookmarks(c.profile)} />
                {c.bookmarks.map((b, i) => (
                  <Row key={`${i}:${b.url}`} url={b.url} title={b.title} detail={b.folder ? `${b.folder} · ${host(b.url)}` : host(b.url)} onOpen={onOpen} />
                ))}
              </div>
            ))}
          </>
        )}
      </div>
    </Dropdown>
  )
}

/** The pages the browser has opened, the most lately first, under a search;
 * a click opens one in the tab shown. Each can be taken out, or all
 * cleared. */
export function HistoryList({ onOpen, onClose }: { onOpen(url: string): void; onClose(): void }) {
  const m = useT()
  const t = m.conversation.browser
  const locale = useLocale((s) => s.locale)
  const [filter, setFilter] = useState('')
  const [failed, setFailed] = useState(false)
  const [pages, setPages] = useState<Visit[]>()
  // The pages for what is typed; the latest asked wins.
  const asked = useRef(0)
  const look = (typed: string) => {
    const ask = ++asked.current
    setFailed(false)
    void desktop.browser.history.list(typed).then(
      (p) => ask === asked.current && setPages(p),
      () => {
        if (ask !== asked.current) return
        setPages(undefined)
        setFailed(true)
      },
    )
  }
  useEffect(() => look(''), [])

  return (
    <Dropdown onClose={onClose}>
      <div className="border-b border-line p-2">
        <Input
          autoFocus
          aria-label={t.filterHistory}
          placeholder={t.filterHistory}
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value)
            look(e.target.value)
          }}
        />
      </div>
      <div className="overflow-y-auto py-1">
        {!pages ? <ListStatus failed={failed} /> : pages.length === 0 ? (
          <p className="px-3 py-4 text-center text-small text-fg-subtle">{filter.trim() ? t.noHistoryMatch : t.noHistory}</p>
        ) : (
          pages.map((page) => (
            <Row
              key={page.url}
              url={page.url}
              title={page.title || written(page.url)}
              detail={`${host(page.url)} · ${clockTime(m, locale, new Date(page.last).toISOString())}`}
              onOpen={onOpen}
              removeLabel={t.removeVisit}
              onRemove={async () => {
                if (await removeVisit(page.url)) setPages((p) => p?.filter((v) => v.url !== page.url))
              }}
            />
          ))
        )}
      </div>
      {!filter.trim() && !!pages?.length && (
        <div className="flex justify-end border-t border-line p-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              if (confirm(t.clearHistoryConfirm) && (await clearHistory())) setPages([])
            }}
          >
            {t.clearHistory}
          </Button>
        </div>
      )}
    </Dropdown>
  )
}

function ListStatus({ failed }: { failed: boolean }) {
  const t = useT().conversation.browser
  return (
    <div role="status" className="flex justify-center px-3 py-4 text-small">
      {failed ? <p className="text-danger">{t.listFailed}</p> : <Loader label={t.loading} />}
    </div>
  )
}

/** A list under the address bar, at its right, over the page: the page's
 * view steps aside while it is open. It closes on a click elsewhere, other
 * than on a list's own button, or Escape. */
function Dropdown({ onClose, children }: { onClose(): void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node) && !(e.target as Element).closest?.('[data-list-toggle]')) onClose()
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing) return
      e.preventDefault()
      box.current?.closest('aside')?.querySelector<HTMLButtonElement>('[data-list-toggle][aria-pressed=true]')?.focus()
      onClose()
    }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', escape)
    }
  }, [onClose])
  return (
    <div
      ref={box}
      className="absolute top-full right-2 z-20 mt-1 flex max-h-[min(70vh,calc(100vh-12rem))] w-96 max-w-[calc(100%-1rem)] animate-enter flex-col overflow-hidden rounded-xl bg-raised shadow-lg dark:ring-1 dark:ring-line motion-reduce:animate-fade"
    >
      {children}
    </div>
  )
}

/** The pages offered for what is typed in the address bar; the person
 * picks one with the arrow keys or the pointer. Pressing on one keeps the
 * address bar focused until the click opens it. */
export function Offered({ id, items, pick, onPick, onOpen }: { id: string; items: Suggestions['items']; pick: number; onPick(i: number): void; onOpen(url: string): void }) {
  const t = useT().conversation.browser
  useEffect(() => {
    if (pick >= 0) document.getElementById(`${id}-${pick}`)?.scrollIntoView({ block: 'nearest' })
  }, [id, pick])
  return (
    <ul
      id={id}
      role="listbox"
      aria-label={t.offered}
      className="absolute top-full right-2 left-2 z-20 mt-1 max-h-[min(70vh,calc(100vh-12rem))] animate-enter overflow-y-auto rounded-xl bg-raised p-1 shadow-lg dark:ring-1 dark:ring-line motion-reduce:animate-fade"
    >
      {items.map((page, i) => (
        <li
          key={page.url}
          id={`${id}-${i}`}
          role="option"
          aria-selected={i === pick}
          title={page.url}
          onMouseDown={(e) => e.preventDefault()}
          onMouseEnter={() => onPick(i)}
          onClick={() => onOpen(page.url)}
          className={cn('flex cursor-default items-center gap-2 rounded-lg px-2 py-2 text-small', i === pick && 'bg-hover')}
        >
          {page.bookmarked ? (
            <Star size={14} aria-label={t.bookmarked} className="shrink-0 text-fg-subtle" />
          ) : (
            <History size={14} aria-label={t.visited} className="shrink-0 text-fg-subtle" />
          )}
          <span className="flex min-w-0 flex-1 flex-col">
            {page.title && <span className="truncate text-ui text-fg">{page.title}</span>}
            <span className="truncate text-fg-muted">{written(page.url)}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

function Group({ label }: { label: string }) {
  return <div className="truncate px-4 pt-2 pb-1 text-small font-semibold text-fg-muted">{label}</div>
}

/** A page in a list: its title, and under it where it is; a click opens
 * it. One that can be taken out of the list shows how on hover. */
function Row({ url, title, detail, onOpen, removeLabel, onRemove }: { url: string; title: string; detail: string; onOpen(url: string): void; removeLabel?: string; onRemove?(): void }) {
  return (
    <div className="group flex items-center gap-1 px-1">
      <button
        type="button"
        title={url}
        onClick={() => onOpen(url)}
        className="flex min-w-0 flex-1 flex-col rounded-lg px-3 py-1.5 text-left hover:bg-hover focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
      >
        <span className="truncate text-ui font-medium text-fg">{title}</span>
        <span className="truncate text-small text-fg-muted">{detail}</span>
      </button>
      {onRemove && removeLabel && (
        <IconButton label={removeLabel} size="sm" className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100" onClick={onRemove}>
          <X size={12} />
        </IconButton>
      )}
    </div>
  )
}

/** An address as people write it: no scheme, no www., no lone slash. */
function written(url: string): string {
  return url
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/^([^/?#]*)\/$/, '$1')
}

function host(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}
