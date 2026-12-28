// The workspace's files beside the conversation, read-only: a tree that
// reads each folder when it opens, and a file's preview in its place. The
// preview's path leads back: each folder in it lists its files to jump to,
// and a double-click returns to that folder in the tree. The agent changes
// files as it works, so reloading reads every open folder again. A
// Markdown file shows its images, and its links to other files open them;
// a CSV or TSV file shows as a table.

import type { FileEntryRow, WorkspaceRow } from '@ollupi/protocol'
import { cn, IconButton, Loader } from '@ollupi/ui'
import { ArrowLeft, ChevronRight, ChevronsDownUp, Code, Eye, Folder, FolderOpen, RotateCw } from 'lucide-react'
import { Fragment, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react'
import { parseTable, separatorOf } from '../../domains/csv'
import { readFolder, readPreview, releasePreview, type FilePreview } from '../../domains/files'
import { showFile, usePanelFile } from '../../domains/navigation'
import { useConnection } from '../../gateway/connection'
import { useLocale, useT } from '../../i18n'
import { fileSize } from '../../i18n/format'
import { ThreadWorkspace } from '../common/FileLink'
import { Markdown } from '../common/Markdown'
import { CodeBlock, CopyButton } from '../common/CodeBlock'
import { FileIcon, FileName } from './FileLabel'
import { SidePanel, usePanelWidths } from './SidePanel'

export function FilesPanel({ workspace }: { workspace: WorkspaceRow }) {
  const t = useT().conversation.files
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  // Kept with navigation, so a path in the conversation can open its file here.
  const shown = usePanelFile()
  const { environmentId } = workspace
  const file = shown?.workspaceId === workspace.id && shown.environmentId === environmentId ? shown.path : undefined
  const setFile = (path: string | undefined) => showFile(workspace.id, path, environmentId)
  // Bumped by reload: every open folder and the open file read again.
  const [version, setVersion] = useState(0)
  const connected = useConnection((s) => s.gateway === 'connected')
  useEffect(() => useConnection.subscribe((now, before) => {
    if (now.gateway === 'connected' && before.gateway !== 'connected') setVersion((v) => v + 1)
  }), [])
  // A file or folder to focus after its ancestors finish loading.
  const [revealed, setRevealed] = useState<string>()
  // Markdown and tables show rendered until asked for their source, and stay so from file to file.
  const [source, setSource] = useState(false)
  const collapse = () => {
    setExpanded(new Set())
    setRevealed(undefined)
  }
  const toggle = (path: string) => setExpanded((s) => flip(s, path))
  const reveal = (folder: string, target = folder) => {
    setExpanded((s) => {
      const next = new Set(s)
      const parts = folder ? folder.split('/') : []
      parts.forEach((_, i) => next.add(parts.slice(0, i + 1).join('/')))
      return next
    })
    setRevealed(target || undefined)
    setFile(undefined)
  }

  return (
    <SidePanel
      panel="files"
      width="wide"
      title={workspace.name}
      chrome={!connected ? <p role="status" className="px-5 pb-2 text-small text-fg-muted">{t.offline}</p> : undefined}
      closeLabel={t.close}
      actions={
        <>
          {!file && expanded.size > 0 && (
            <IconButton label={t.collapse} size="sm" onClick={collapse}>
              <ChevronsDownUp size={16} />
            </IconButton>
          )}
          <IconButton label={t.reload} size="sm" disabled={!connected} onClick={() => setVersion((v) => v + 1)}>
            <RotateCw size={14} />
          </IconButton>
        </>
      }
    >
      {file === undefined ? (
        <Entries
          workspaceId={workspace.id} environmentId={environmentId}
          path=""
          depth={0}
          expanded={expanded}
          version={version}
          onToggle={toggle}
          onOpen={setFile}
          revealed={revealed}
          onRevealed={() => setRevealed(undefined)}
        />
      ) : (
        // A link in a Markdown file opens the file it names here.
        <ThreadWorkspace.Provider value={workspace}>
          <Preview
            key={file}
            workspaceId={workspace.id} environmentId={environmentId}
            rootPath={workspace.rootPath}
            name={workspace.name}
            path={file}
            version={version}
            source={source}
            onSource={setSource}
            onOpen={setFile}
            onReveal={reveal}
          />
        </ThreadWorkspace.Provider>
      )}
    </SidePanel>
  )
}

const join = (path: string, name: string) => (path ? `${path}/${name}` : name)

/** The set with path added, or taken out if it was there. */
function flip(set: ReadonlySet<string>, path: string): ReadonlySet<string> {
  const next = new Set(set)
  if (!next.delete(path)) next.add(path)
  return next
}

function Entries({
  workspaceId,
  environmentId,
  path,
  depth,
  expanded,
  version,
  onToggle,
  onOpen,
  revealed,
  onRevealed,
}: {
  workspaceId: string
  environmentId?: string
  path: string
  depth: number
  expanded: ReadonlySet<string>
  version: number
  onToggle(path: string): void
  onOpen(path: string): void
  revealed?: string
  onRevealed?(): void
}) {
  const t = useT().conversation.files
  const connected = useConnection((s) => s.gateway === 'connected')
  const [entries, setEntries] = useState<FileEntryRow[] | null>()
  useEffect(() => {
    let live = true
    if (useConnection.getState().gateway !== 'connected') return
    void readFolder(workspaceId, path, environmentId).then((rows) => {
      if (live) setEntries(rows ?? null)
    })
    return () => {
      live = false
    }
  }, [workspaceId, environmentId, path, version])

  const indent = Math.min(depth * 16, 80)
  if (!entries?.length) {
    if (entries === undefined && !connected) return null
    return (
      <div role="status" style={{ paddingLeft: 4 + indent }} className={cn('flex min-h-8 items-center text-small', entries === null ? 'text-danger' : 'text-fg-muted')}>
        {entries === undefined ? <Loader label={t.loadingFolder} /> : entries === null ? t.unavailableFolder : t.empty}
      </div>
    )
  }
  return (
    <ul
      role={depth === 0 ? 'tree' : 'group'}
      aria-label={depth === 0 ? t.title : undefined}
      className={cn('relative flex flex-col', depth > 0 && depth <= 5 && 'before:pointer-events-none before:absolute before:inset-y-0 before:left-(--branch) before:border-l before:border-line')}
      style={{ '--branch': `${indent + 12}px` } as CSSProperties}
      onKeyDown={depth === 0 ? navigateTree : undefined}
    >
      {entries.map((e) => {
        const p = join(path, e.name)
        const open = e.kind === 'folder' && expanded.has(p)
        return (
          <li key={e.name} role="treeitem" aria-expanded={e.kind === 'folder' ? open : undefined}>
            <button
              type="button"
              title={p}
              ref={
                p === revealed
                  ? (el) => {
                      if (!el) return
                      el.scrollIntoView({ block: 'center' })
                      el.focus({ preventScroll: true })
                      onRevealed?.()
                    }
                  : undefined
              }
              onClick={() => (e.kind === 'folder' ? onToggle(p) : onOpen(p))}
              style={{ paddingLeft: 4 + indent }}
              className={cn(
                'flex h-8 w-full items-center gap-1 rounded-lg pr-2 text-left text-ui text-fg transition-colors duration-100 ease-standard hover:bg-hover focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none',
                open && 'font-semibold',
                e.kind === 'file' && 'focus:bg-selected',
              )}
            >
              <ChevronRight
                size={14}
                aria-hidden
                className={cn('shrink-0 text-fg-subtle transition duration-160 ease-standard', e.kind === 'file' && 'invisible', open && 'rotate-90')}
              />
              <span className="flex min-w-0 items-center gap-2">
                {e.kind === 'folder' ? (
                  <>
                    {open ? <FolderOpen size={16} aria-hidden className="shrink-0 text-ink" /> : <Folder size={16} aria-hidden className="shrink-0 text-fg-muted" />}
                    <span className="truncate">{e.name}</span>
                  </>
                ) : (
                  <>
                    <FileIcon name={e.name} />
                    <FileName name={e.name} />
                  </>
                )}
              </span>
            </button>
            {open && (
              <Entries
                workspaceId={workspaceId} environmentId={environmentId}
                path={p}
                depth={depth + 1}
                expanded={expanded}
                version={version}
                onToggle={onToggle}
                onOpen={onOpen}
                revealed={revealed}
                onRevealed={onRevealed}
              />
            )}
          </li>
        )
      })}
    </ul>
  )
}

function navigateTree(event: React.KeyboardEvent<HTMLUListElement>) {
  const button = event.target
  if (!(button instanceof HTMLButtonElement) || !event.key.startsWith('Arrow') || event.altKey || event.metaKey || event.ctrlKey) return
  event.preventDefault()
  const item = button.parentElement!
  const expanded = item.getAttribute('aria-expanded')
  if (event.key === 'ArrowLeft') {
    if (expanded === 'true') button.click()
    else item.parentElement?.closest('[role=treeitem]')?.querySelector('button')?.focus()
  } else if (event.key === 'ArrowRight') {
    if (expanded === 'false') button.click()
    else item.querySelector<HTMLButtonElement>('[role=group] button')?.focus()
  } else {
    const rows = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=treeitem] > button')]
    rows[rows.indexOf(button) + (event.key === 'ArrowDown' ? 1 : -1)]?.focus()
  }
}

/** Shiki's language for a file: its extension, or a name like Dockerfile. */
function languageOf(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase()
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(dot + 1) : name
}

const isMarkdown = (path: string) => /\.(md|markdown|mdx)$/i.test(path)

function Preview({
  workspaceId,
  environmentId,
  rootPath,
  name,
  path,
  version,
  source,
  onSource,
  onOpen,
  onReveal,
}: {
  workspaceId: string
  environmentId?: string
  /** The workspace's folder when known. */
  rootPath: string
  name: string
  path: string
  version: number
  source: boolean
  onSource(source: boolean): void
  onOpen(path: string): void
  onReveal(folder: string, target?: string): void
}) {
  const t = useT().conversation.files
  const locale = useLocale((s) => s.locale)
  const [file, setFile] = useState<FilePreview | null>()
  useEffect(() => {
    let live = true
    setFile(undefined)
    let read: FilePreview | undefined
    void readPreview(workspaceId, path, environmentId, version > 0).then((f) => {
      if (!live) return releasePreview(f)
      read = f
      setFile(f ?? null)
    })
    return () => {
      live = false
      releasePreview(read)
    }
  }, [workspaceId, environmentId, path, version])
  const markdown = isMarkdown(path)
  const separator = separatorOf(path)
  const renders = markdown || separator !== undefined
  const rendered = renders && !source
  const inFile = useMemo(() => ({ workspaceId, environmentId, rootPath, path, version }), [workspaceId, environmentId, rootPath, path, version])

  const filename = path.slice(path.lastIndexOf('/') + 1)
  const folder = path.split('/').slice(0, -1).join('/')
  return (
    <div className="flex min-h-full flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-1">
          <IconButton label={t.showInList} size="sm" onClick={() => onReveal(folder, path)}>
            <ArrowLeft size={16} />
          </IconButton>
          <Crumbs workspaceId={workspaceId} environmentId={environmentId} name={name} path={path} version={version} onOpen={onOpen} onReveal={onReveal} />
        </div>
        <div className="flex items-center gap-1 pl-1">
          <FileIcon name={filename} size={20} />
          <div className="ml-1 min-w-0 flex-1">
            <h3 className="selectable text-ui font-semibold break-all">{filename}</h3>
            {file && <p className="text-small text-fg-muted tabular-nums">{fileSize(locale, file.size)}</p>}
          </div>
          {renders && (
            <IconButton label={rendered ? t.showSource : t.showRendered} size="sm" onClick={() => onSource(rendered)}>
              {rendered ? <Code size={16} /> : <Eye size={16} />}
            </IconButton>
          )}
          <CopyButton text={rootPath ? `${rootPath}/${path}` : path} label={t.copyPath} />
        </div>
      </div>
      {file === null ? (
        <p className="text-small text-danger">{t.unavailableFile}</p>
      ) : file === undefined ? (
        <div className="flex justify-center py-8">
          <Loader label={t.loadingFile} />
        </div>
      ) : file.kind === 'text' && file.size === 0 ? (
        <p className="text-small text-fg-muted">{t.emptyFile}</p>
      ) : file.kind === 'text' ? (
        <>
          {!rendered ? (
            <CodeBlock code={file.text} label={languageOf(path)} />
          ) : markdown ? (
            <Markdown text={file.text} file={inFile} />
          ) : (
            <Table text={file.text} separator={separator!} truncated={file.truncated} label={languageOf(path)} />
          )}
          {file.truncated && <p className="text-small text-fg-subtle">{t.truncated(fileSize(locale, file.size))}</p>}
        </>
      ) : file.kind === 'image' ? (
        <img src={file.url} alt={path} decoding="async" className="max-w-full self-start rounded-xl object-contain" />
      ) : file.kind === 'video' ? (
        <video src={file.url} controls playsInline preload="metadata" className="max-w-full self-start rounded-xl bg-surface" aria-label={path} />
      ) : file.kind === 'pdf' ? (
        <Pdf data={file.data} title={path} />
      ) : (
        <p className="text-small text-fg-subtle">{t.binary(fileSize(locale, file.size))}</p>
      )}
    </div>
  )
}

/** A CSV or TSV file as a table, its first row the heading, drawn as a
 * Markdown table is. A file with no rows shows as its source. */
function Table({ text, separator, truncated, label }: { text: string; separator: string; truncated: boolean; label: string }) {
  const rows = useMemo(() => parseTable(text, separator, truncated), [text, separator, truncated])
  if (rows.length === 0) return <CodeBlock code={text} label={label} />
  const [head, ...body] = rows
  return (
    <div className="markdown">
      <table>
        <thead>
          <tr>
            {head!.map((cell, i) => (
              <th key={i}>{cell}</th>
            ))}
          </tr>
        </thead>
        {body.length > 0 && (
          <tbody>
            {body.map((row, r) => (
              <tr key={r}>
                {row.map((cell, i) => (
                  <td key={i} className="whitespace-pre-line">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        )}
      </table>
    </div>
  )
}

/** A PDF in Chromium's viewer, with its pages, zoom and search, filling
 * the panel below the path. */
function Pdf({ data, title }: { data: Uint8Array<ArrayBuffer>; title: string }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    const u = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }))
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [data])
  // The viewer would take the pointer from an edge being dragged across it.
  const resizing = usePanelWidths((s) => s.resizing)
  return url ? (
    <iframe src={url} title={title} className={cn('min-h-96 w-full flex-1 rounded-xl bg-surface', resizing && 'pointer-events-none')} />
  ) : null
}

/** The folders leading to the open file, starting with the workspace. */
function Crumbs({
  workspaceId,
  environmentId,
  name,
  path,
  version,
  onOpen,
  onReveal,
}: {
  workspaceId: string
  environmentId?: string
  name: string
  path: string
  version: number
  onOpen(path: string): void
  onReveal(folder: string): void
}) {
  const t = useT().conversation.files
  const parts = path.split('/').slice(0, -1)
  const folders = ['', ...parts.map((_, i) => parts.slice(0, i + 1).join('/'))]
  return (
    <nav aria-label={t.path} className="flex min-w-0 flex-1 flex-wrap items-center text-small">
      {folders.map((folder, i) => (
        <Fragment key={folder}>
          <FolderCrumb workspaceId={workspaceId} environmentId={environmentId} folder={folder} label={i === 0 ? name : parts[i - 1]!} version={version} onOpen={onOpen} onReveal={onReveal} />
          {i < folders.length - 1 && <ChevronRight size={12} aria-hidden className="text-fg-subtle" />}
        </Fragment>
      ))}
    </nav>
  )
}

/** One folder of the path. A click lists its files beside it, to open
 * another; a double-click goes back to it in the tree, as does the list's
 * first item for the keyboard. */
function FolderCrumb({
  workspaceId,
  environmentId,
  folder,
  label,
  version,
  onOpen,
  onReveal,
}: {
  workspaceId: string
  environmentId?: string
  folder: string
  label: string
  version: number
  onOpen(path: string): void
  onReveal(folder: string): void
}) {
  const t = useT().conversation.files
  const menu = useRef<HTMLDivElement>(null)
  const id = useId()
  const anchor = `--crumb-${id.replace(/[^\w-]/g, '')}`
  // The list reads its folder only while it shows.
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  // A double-click's second click has already shut the list.
  const leave = (then: () => void) => {
    if (menu.current?.matches(':popover-open')) menu.current.hidePopover()
    then()
  }
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        title={t.folderHint}
        aria-expanded={open}
        onDoubleClick={() => leave(() => onReveal(folder))}
        style={{ anchorName: anchor } as CSSProperties}
        className={cn(
          'h-6 max-w-full truncate rounded px-1 text-fg-muted transition-colors duration-100 ease-standard hover:bg-hover hover:text-fg focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none',
          open && 'bg-hover text-fg',
        )}
      >
        {label}
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        onToggle={(e) => setOpen(e.newState === 'open')}
        // Under its folder, or wherever the window leaves room.
        style={
          {
            positionAnchor: anchor,
            inset: 'auto',
            top: 'anchor(bottom)',
            left: 'anchor(left)',
            positionTryFallbacks: 'flip-block, flip-inline',
          } as CSSProperties
        }
        className="m-0 mt-1 max-h-80 w-72 overflow-y-auto rounded-xl bg-raised p-1 font-sans text-fg shadow-lg dark:ring-1 dark:ring-line"
      >
        <button
          type="button"
          onClick={() => leave(() => onReveal(folder))}
          className="flex h-8 w-full items-center gap-1.5 rounded-lg px-3 text-left text-ui text-fg-muted transition-colors duration-100 ease-standard hover:bg-hover hover:text-fg focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
        >
          <Folder size={14} className="shrink-0" />
          {t.showInList}
        </button>
        <div className="my-1 border-t border-line" />
        {open && (
          <Entries
            workspaceId={workspaceId} environmentId={environmentId}
            path={folder}
            depth={0}
            expanded={expanded}
            version={version}
            onToggle={(p) => setExpanded((s) => flip(s, p))}
            onOpen={(p) => leave(() => onOpen(p))}
          />
        )}
      </div>
    </>
  )
}
