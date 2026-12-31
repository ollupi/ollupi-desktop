// What a turn made or changed, as files you can open: shown under the
// answer once the turn is over, so the result comes before the work behind
// it (PRODUCT.md, principle 0). A file inside the thread's workspace opens
// in the Files panel from its card; the files are where the workspace is,
// which may be another machine than the window's, so they open nowhere
// else.

import { cn } from '@ollupi/ui'
import { useConnection } from '../../gateway/connection'
import { ChevronDown, ChevronRight, FileText, FileVideo, Image } from 'lucide-react'
import { useContext, useEffect, useId, useState } from 'react'
import { workspacePath } from '../../domains/filePaths'
import { isImagePath, isVideoPath, readMedia } from '../../domains/files'
import { showFile } from '../../domains/navigation'
import { useT } from '../../i18n'
import { CachedVideo } from '../common/CachedVideo'
import { ThreadWorkspace } from '../common/FileLink'

/** Reveal additional files here, independently of the tool log. */
const SHOWN = 3

export function ResultFiles({ paths }: { paths: string[] }) {
  const workspace = useContext(ThreadWorkspace)
  const t = useT().conversation.results
  const [expanded, setExpanded] = useState(false)
  const id = useId()
  if (paths.length === 0) return null
  return (
    <div className="w-full max-w-130 rounded-3xl bg-surface p-1.5">
      {paths.length > 1 && (
        <div className="flex items-baseline justify-between px-3 pt-2 pb-1">
          <span className="text-display text-fg tabular-nums">{paths.length}</span>
          <span className="text-caption text-fg-muted">files</span>
        </div>
      )}
      <ul id={id}>
        {(expanded ? paths : paths.slice(0, SHOWN)).map((path) => {
          // ollupi names a file inside the workspace relative to its root.
          const inside = workspace ? workspacePath(path, workspace.rootPath) : undefined
          const full = path.startsWith('/') || !workspace?.rootPath ? path : `${workspace.rootPath}/${path}`
          const slash = full.lastIndexOf('/')
          const name = full.slice(slash + 1)
          const folder = slash > 0 ? full.slice(full.lastIndexOf('/', slash - 1) + 1, slash) : ''
          const Icon = isImagePath(path) ? Image : isVideoPath(path) ? FileVideo : FileText
          const media = workspace && inside && (isImagePath(inside) || isVideoPath(inside))
          return (
            <li key={path} className="flex flex-col">
              {media && workspace && inside && (isVideoPath(inside) ? (
                <CachedVideo workspaceId={workspace.id} environmentId={workspace.environmentId} path={inside} name={name} />
              ) : (
                <InlineResultMedia
                  workspaceId={workspace.id}
                  environmentId={workspace.environmentId}
                  path={inside}
                  name={name}
                  onOpen={() => showFile(workspace.id, inside, workspace.environmentId)}
                />
              ))}
              <button
                type="button"
                disabled={!inside}
                title={full}
                onClick={() => workspace && inside && showFile(workspace.id, inside, workspace.environmentId)}
                className="flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left enabled:hover:bg-canvas focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none disabled:cursor-default"
              >
                <Icon size={16} className="shrink-0 text-ink" aria-hidden />
                <span className="min-w-0 flex-1 truncate text-ui font-semibold text-fg">{name}</span>
                {folder && <span className="max-w-1/3 truncate text-small text-fg-muted"><span className="sr-only">{t.inFolder(folder)}</span><span aria-hidden>{folder}</span></span>}
                {inside && <ChevronRight size={14} className="shrink-0 text-fg-subtle" aria-hidden />}
              </button>
            </li>
          )
        })}
      </ul>
      {paths.length > SHOWN && (
        <button
          type="button"
          aria-controls={id}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="flex min-h-8 w-full items-center gap-2.5 rounded-xl px-3 text-small font-medium text-ink hover:bg-canvas focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
        >
          <ChevronDown size={16} className={cn('transition-transform motion-reduce:transition-none', expanded && 'rotate-180')} aria-hidden />
          {expanded ? t.less : t.more(paths.length - SHOWN)}
        </button>
      )}
    </div>
  )
}

function InlineResultMedia({
  workspaceId,
  environmentId,
  path,
  name,
  onOpen,
}: {
  workspaceId: string
  environmentId?: string
  path: string
  name: string
  onOpen: () => void
}) {
  const connected = useConnection((s) => s.gateway === 'connected')
  const [media, setMedia] = useState<{ kind: 'image' | 'video'; url: string }>()
  useEffect(() => {
    let live = true
    let shown: string | undefined
    void readMedia(workspaceId, path, environmentId).then((m) => {
      if (!live) return m && URL.revokeObjectURL(m.url)
      shown = m?.url
      setMedia(m)
    })
    return () => {
      live = false
      if (shown) URL.revokeObjectURL(shown)
    }
  }, [workspaceId, environmentId, path, connected])
  if (!media) return null
  return (
    <button
      type="button"
      onClick={onOpen}
      className="max-w-full self-start overflow-hidden rounded-xl bg-surface focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
    >
      <img src={media.url} alt={name} className="max-h-96 max-w-full rounded-xl object-contain" />
    </button>
  )
}
