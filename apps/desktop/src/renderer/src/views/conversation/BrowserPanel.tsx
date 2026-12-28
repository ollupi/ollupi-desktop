// The conversation's tabs of the app's browser: the pages its agent works
// in, which the person can watch and use; the agent acts in the tab shown.
// The page itself is a view the main process lays over this panel's area, so
// the panel reports where that area is whenever it moves or resizes. The
// view is drawn above the whole interface, so nothing else may lie over its
// area: the tabs and address bar are a region of their own whose menus and
// tooltips stay out of it, and the view steps aside only for what is meant
// to lie over the page: the panel's own lists, a dialog, a dragged edge.
// The browser opened with no tab starts at Google, as does a new tab; what is
// typed in the address bar opens as an address when it is one, and is
// searched for on Google when it is not.
// A star keeps the page shown among the person's bookmarks, which open from
// a list beside Chrome's. The pages visited open from the history, newest
// first, where the person can also take one out or clear them all. Typing an
// address offers the pages visited and bookmarked that match it, and
// completes the best one's address in place.
// A page's download is saved where the person chooses in the save dialog, and
// the panel then says where it went, with a way to show it in Finder.

import { Button, cn, IconButton, Input, useDialogOpen } from '@ollupi/ui'
import { ArrowLeft, ArrowRight, BookMarked, CircleAlert, Download, Globe, History, Plus, RotateCw, ShieldAlert, Star, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Bookmark, BrowserDownload, BrowserPermission, BrowserState, BrowserTab, Suggestions } from '../../../../shared/ipc'
import { addBookmark, openPage, removeBookmark } from '../../domains/browser'
import { useT } from '../../i18n'
import { desktop } from '../../platform/desktop'
import { CLEAR_OF_EDGE, SidePanel, usePanelWidths } from './SidePanel'
import { Bookmarks, HistoryList, Offered } from './BrowserLists'

export function BrowserPanel({ thread }: { thread: string }) {
  const t = useT().conversation.browser
  const [state, setState] = useState<BrowserState>()
  const [address, setAddress] = useState<string>()
  const area = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [own, setOwn] = useState<Bookmark[]>([])
  // The list open under the address bar, if one is.
  const [listing, setListing] = useState<'bookmarks' | 'history'>()
  // What the address bar offers for what is typed; the latest asked wins.
  const [offer, setOffer] = useState<Suggestions>()
  const asked = useRef(0)
  const [completing, setCompleting] = useState(false)
  const [pick, setPick] = useState(-1)
  // The last download the page made: where it went, or that it failed.
  const [saved, setSaved] = useState<BrowserDownload>()
  // What pages asked to use of the Mac, the oldest first: the person answers
  // them one at a time, and the page waits for its answer.
  const [questions, setQuestions] = useState<BrowserPermission[]>([])
  const question = questions[0]

  useEffect(() => {
    // The browser opened: with no tab yet, it starts at Google.
    void desktop.browser.start(thread)
    void desktop.browser.state(thread).then(setState)
    void desktop.browser.bookmarks.list().then((l) => setOwn(l.own), () => setOwn([]))
    const offState = desktop.browser.onState((t, s) => t === thread && setState(s))
    const offDownload = desktop.browser.onDownloaded((t, d) => t === thread && setSaved(d))
    const offPermission = desktop.browser.onPermissionAsked((t, q) => t === thread && setQuestions((all) => [...all, q]))
    const offClosed = desktop.browser.onPermissionClosed((t, id) => t === thread && setQuestions((all) => all.filter((q) => q.id !== id)))
    return () => {
      offState()
      offDownload()
      offPermission()
      offClosed()
    }
  }, [thread])

  // Offered only while an address is being typed. The best page's address
  // completes what is typed, selected so the next key replaces it, unless the
  // last key deleted.
  const offered = address?.trim() ? (offer?.items ?? []) : []
  const inline = offer?.inline
  const completion =
    completing && address && inline && !/\s/.test(address) && inline.text.toLowerCase().startsWith(address.toLowerCase()) ? inline.text.slice(address.length) : ''
  useLayoutEffect(() => {
    if (completion && address) input.current?.setSelectionRange(address.length, address.length + completion.length)
  }, [address, completion])
  const typing = (typed: string, deleted: boolean) => {
    setAddress(typed)
    setPick(-1)
    setCompleting(!deleted)
    const ask = ++asked.current
    void desktop.browser.suggest(typed).then(
      (o) => ask === asked.current && setOffer(o),
      () => ask === asked.current && setOffer(undefined),
    )
  }
  const stopTyping = () => {
    asked.current++
    setAddress(undefined)
    setOffer(undefined)
    setPick(-1)
  }
  // The page takes the keys once it opens, as in a browser.
  const go = (url: string | undefined) => {
    stopTyping()
    if (!url?.trim()) return
    input.current?.blur()
    void openPage(thread, url)
  }

  // Shown only once a page is open; until then the panel says what it is for.
  // Hidden while the panel's edge is dragged, as it would take the pointer,
  // and while the bookmarks list or what the address bar offers is open, or
  // a dialog lies over the window, as it would cover them.
  const open = !!state?.url
  const resizing = usePanelWidths((s) => s.resizing)
  const dialog = useDialogOpen()
  const covered = !!listing || offered.length > 0 || dialog
  useLayoutEffect(() => {
    const el = area.current
    if (!el || !open || resizing || covered) return
    // The page's view follows this area's rectangle, and the area also moves
    // when its own size does not: the window narrows, or a column beside the
    // panel takes another share. No resize observer reports a move, and a page
    // left behind shows outside the panel, over the conversation; so the
    // rectangle is read each frame and the page placed again when it changes.
    let placed = ''
    const place = () => {
      const r = el.getBoundingClientRect()
      const now = `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`
      if (now === placed) return
      placed = now
      // An area with no room shows no page, as when the panel collapses.
      const bounds = r.width > 0 && r.height > 0 ? { x: r.left, y: r.top, width: r.width, height: r.height } : undefined
      void desktop.browser.place(thread, bounds)
    }
    place()
    let frame = requestAnimationFrame(function watch() {
      place()
      frame = requestAnimationFrame(watch)
    })
    return () => {
      cancelAnimationFrame(frame)
      void desktop.browser.place(thread, undefined)
    }
  }, [open, resizing, covered, thread])

  const kept = !!state?.url && own.some((b) => b.url === state.url)

  return (
    <SidePanel
      panel="browser"
      width="half"
      bare
      title={t.title}
      closeLabel={t.close}
      actions={
        <>
          <IconButton
            label={kept ? t.unbookmark : t.bookmark}
            size="sm"
            disabled={!open}
            active={kept}
            onClick={async () => {
              if (!state?.url) return
              const next = await (kept ? removeBookmark(state.url) : addBookmark(state.url, state.title))
              if (next) setOwn(next)
            }}
          >
            <Star size={14} fill={kept ? 'currentColor' : 'none'} />
          </IconButton>
          <IconButton label={t.bookmarks} size="sm" active={listing === 'bookmarks'} data-list-toggle onClick={() => setListing((l) => (l === 'bookmarks' ? undefined : 'bookmarks'))}>
            <BookMarked size={14} />
          </IconButton>
          <IconButton label={t.history} size="sm" active={listing === 'history'} data-list-toggle onClick={() => setListing((l) => (l === 'history' ? undefined : 'history'))}>
            <History size={14} />
          </IconButton>
        </>
      }
      chrome={
        <>
          <div className="flex items-center gap-1 px-3">
            <div role="tablist" aria-label={t.tabs} className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none]">
              {state?.tabs.map((tab) => (
                <Tab key={tab.id} tab={tab} active={tab.id === state.active} thread={thread} />
              ))}
            </div>
            <IconButton
              label={t.newTab}
              size="sm"
              onClick={async () => {
                await desktop.browser.newTab(thread)
                input.current?.focus()
              }}
            >
              <Plus size={14} />
            </IconButton>
          </div>
          <form
            className="relative flex shrink-0 items-center gap-1 border-b border-line px-3 py-2"
            onSubmit={(e) => {
              e.preventDefault()
              go(pick >= 0 ? offered[pick]?.url : completion ? inline?.url : address)
            }}
          >
            <IconButton label={t.back} size="sm" disabled={!state?.canGoBack} onClick={() => void desktop.browser.back(thread)}>
              <ArrowLeft size={14} />
            </IconButton>
            <IconButton label={t.forward} size="sm" disabled={!state?.canGoForward} onClick={() => void desktop.browser.forward(thread)}>
              <ArrowRight size={14} />
            </IconButton>
            <IconButton label={t.reload} size="sm" disabled={!open} onClick={() => void desktop.browser.reload(thread)}>
              <RotateCw size={14} className={cn(state?.loading && 'motion-safe:animate-spin')} />
            </IconButton>
            {/* Shows where the page is, unless the person is typing another address. */}
            <Input
              ref={input}
              aria-label={t.address}
              role="combobox"
              aria-autocomplete="both"
              aria-expanded={offered.length > 0}
              aria-controls={`${thread}-offered`}
              aria-activedescendant={pick >= 0 ? `${thread}-offered-${pick}` : undefined}
              spellCheck={false}
              className="ml-1 min-w-0 flex-1 px-2 font-mono text-small"
              title={state?.url}
              placeholder={t.addressPlaceholder}
              value={address === undefined ? (state?.url ?? '') : address + completion}
              onChange={(e) => typing(e.target.value, (e.nativeEvent as InputEvent).inputType?.startsWith('delete') ?? false)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  if (!offered.length) return
                  e.preventDefault()
                  setPick((p) => (e.key === 'ArrowDown' ? Math.min(p + 1, offered.length - 1) : Math.max(p - 1, -1)))
                } else if (e.key === 'Escape') {
                  // First what is offered goes, then what was typed.
                  e.preventDefault()
                  if (offered.length || completion) {
                    asked.current++
                    setOffer(undefined)
                    setCompleting(false)
                    setPick(-1)
                  } else stopTyping()
                }
              }}
              onFocus={(e) => e.target.select()}
              onBlur={stopTyping}
            />
            {offered.length > 0 && <Offered id={`${thread}-offered`} items={offered} pick={pick} onPick={setPick} onOpen={go} />}
          </form>
          <div className="relative">
            {listing === 'bookmarks' && (
              <Bookmarks
                onOpen={(url) => {
                  setListing(undefined)
                  void openPage(thread, url)
                }}
                onClose={() => setListing(undefined)}
                onChanged={setOwn}
              />
            )}
            {listing === 'history' && (
              <HistoryList
                onOpen={(url) => {
                  setListing(undefined)
                  void openPage(thread, url)
                }}
                onClose={() => setListing(undefined)}
              />
            )}
          </div>
        </>
      }
    >
      {/* Above the page's view, which covers the area below. */}
      {question && (
        <PermissionNotice
          key={question.id}
          question={question}
          onAnswer={(allow) => {
            setQuestions((all) => all.slice(1))
            void desktop.browser.answerPermission(question.id, allow)
          }}
        />
      )}
      {saved && <DownloadNotice download={saved} onDismiss={() => setSaved(undefined)} />}
      <div ref={area} className={cn('relative min-h-0 flex-1', CLEAR_OF_EDGE)}>
        {!open && (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-8 text-center">
            <Globe size={20} className="text-fg-subtle" />
            <p className="max-w-sm text-small text-fg-subtle">{t.empty}</p>
            {(state?.tabs.length ?? 0) > 1 && <p className="max-w-sm text-small text-fg-subtle">{t.agentActsHere}</p>}
          </div>
        )}
      </div>
    </SidePanel>
  )
}

/** A page asked to use something of the Mac; the person allows or refuses it
 * here, and the page waits for it. It sits above the page's view, which would
 * cover it. */
function PermissionNotice({ question, onAnswer }: { question: BrowserPermission; onAnswer(allow: boolean): void }) {
  const t = useT().conversation.browser
  const what = t.permissionNames[question.permission] ?? question.permission
  return (
    <div role="alertdialog" aria-label={t.permissionAsk(question.host, what)} className="max-h-[50vh] shrink-0 overflow-y-auto border-b border-line bg-surface px-4 py-3">
      <div className="flex items-start gap-2">
        <ShieldAlert size={16} className="mt-0.5 shrink-0 text-warning" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-ui font-semibold [overflow-wrap:anywhere]">{t.permissionAsk(question.host, what)}</p>
          <p className="mt-1 text-small text-fg-muted">{question.keep ? t.permissionRemember : t.permissionEachTime}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <Button size="sm" className="h-7 bg-canvas" onClick={() => onAnswer(false)}>{t.permissionDeny}</Button>
        <Button size="sm" className="h-7 bg-canvas" onClick={() => onAnswer(true)}>{t.permissionAllow}</Button>
      </div>
    </div>
  )
}

/** Where a page's download went, or that it did not finish; a saved file can
 * be shown in Finder. It sits above the page's view, which would cover it. */
function DownloadNotice({ download, onDismiss }: { download: BrowserDownload; onDismiss(): void }) {
  const t = useT().conversation.browser
  const { path } = download
  return (
    <div role="status" className="flex shrink-0 items-center gap-2 border-b border-line bg-raised py-2 pr-2 pl-4 text-small">
      {path ? (
        <>
          <Download size={14} className="shrink-0 text-fg-subtle" aria-hidden />
          <div className="selectable min-w-0 flex-1" title={t.saved(path)}>
            <p className="truncate font-medium">{path.split('/').pop()}</p>
            <p className="truncate text-fg-muted">{path.slice(0, path.lastIndexOf('/') + 1)}</p>
          </div>
          <Button size="sm" variant="ghost" onClick={() => void desktop.revealFile(path)}>
            {t.showInFinder}
          </Button>
        </>
      ) : (
        <>
          <CircleAlert size={14} className="shrink-0 text-danger" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-danger" title={t.downloadFailed(download.name)}>
            {t.downloadFailed(download.name)}
          </span>
        </>
      )}
      <IconButton label={t.dismissDownload} size="sm" className="-my-0.5 shrink-0" onClick={onDismiss}>
        <X size={12} />
      </IconButton>
    </div>
  )
}

/** A tab: its title, which shows it, and a button that closes it. */
function Tab({ tab, active, thread }: { tab: BrowserTab; active: boolean; thread: string }) {
  const t = useT().conversation.browser
  const ref = useRef<HTMLDivElement>(null)
  // The agent can switch tabs too. Keep the selected page in view on resize.
  useLayoutEffect(() => {
    const el = ref.current
    if (!active || !el?.parentElement) return
    const reveal = () => el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    const observer = new ResizeObserver(reveal)
    observer.observe(el.parentElement)
    reveal()
    return () => observer.disconnect()
  }, [active])
  const title = tab.title || tab.url || t.untitled
  return (
    <div
      ref={ref}
      className={cn(
        'group flex h-8 max-w-44 min-w-24 flex-1 items-center gap-1 rounded-lg pr-1 pl-2 text-small transition-colors duration-100 ease-standard',
        active ? 'min-w-32 bg-selected font-semibold text-fg' : 'text-fg-muted hover:bg-hover hover:text-fg',
      )}
    >
      <button
        type="button"
        role="tab"
        aria-selected={active}
        title={tab.url || title}
        onKeyDown={(e) => {
          if (e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
          const tabs = e.currentTarget.closest('[role=tablist]')?.querySelectorAll<HTMLButtonElement>('[role=tab]')
          if (!tabs?.length) return
          const index = Array.from(tabs).indexOf(e.currentTarget)
          const target = e.key === 'ArrowRight' ? index + 1 : index - 1
          e.preventDefault()
          const next = tabs[(target + tabs.length) % tabs.length]
          next?.focus()
          next?.click()
        }}
        className="h-7 min-w-0 flex-1 truncate rounded text-left focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus focus-visible:outline-none"
        onClick={() => void desktop.browser.selectTab(thread, tab.id)}
      >
        {title}
      </button>
      <IconButton
        label={t.closeTab(title)}
        size="sm"
        className={cn('shrink-0', !active && 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100')}
        onClick={() => void desktop.browser.closeTab(thread, tab.id)}
      >
        <X size={12} />
      </IconButton>
    </div>
  )
}
