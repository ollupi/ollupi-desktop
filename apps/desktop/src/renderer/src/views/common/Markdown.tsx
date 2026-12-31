// Markdown as the model writes it. Streamdown parses it, and while a
// message is still streaming it closes what is not closed yet (a code
// fence, a table, emphasis), so a block does not flash as plain text before
// it ends. Every element is drawn as its plain tag, styled by .markdown
// from the design tokens, not by Streamdown's own classes. Code is
// highlighted by Shiki in a light and a dark theme, picked by the scheme,
// with its JavaScript regex engine: the page's CSP allows no WebAssembly,
// which the default engine compiles. A diff's added and removed lines are
// marked, for .markdown to shade. A workspace file's links and images
// are relative to its folder, and its images are read from the workspace.

import { useConnection } from '../../gateway/connection'
import { threadLink } from '@ollupi/core'
import { Dialog } from '@ollupi/ui'
import { createContext, createElement, memo, useContext, useEffect, useMemo, useState, type ComponentProps, type MouseEvent, type ReactNode } from 'react'
import { defaultRehypePlugins, defaultRemarkPlugins, Streamdown, type Components, type ExtraProps } from 'streamdown'
import { openThread } from '../../domains/conversation'
import { linkedPath } from '../../domains/filePaths'
import { isVideoPath, readMedia } from '../../domains/files'
import { useT } from '../../i18n'
import { remarkCjkAutolink } from './cjkAutolink'
import { ReplyPath, ThreadWorkspace } from './FileLink'
import { CachedVideo } from './CachedVideo'
import { MermaidBlock } from './Mermaid'
import { GenerativeCardBlock } from './GenerativeCardBlock'
import { CodeBlock } from './CodeBlock'

type Hast = { properties?: { className?: unknown } } | undefined

/** The tag itself, with its children and attributes but none of
 * Streamdown's classes. GFM's sr-only stays: it hides the footnotes'
 * heading, which is there for screen readers. */
const plain =
  (tag: string) =>
  ({ node, className: _className, ...props }: Record<string, unknown>) => {
    const classes = (node as Hast)?.properties?.className
    return createElement(tag, Array.isArray(classes) && classes.includes('sr-only') ? { ...props, className: 'sr-only' } : props)
  }

/** A link within the message (a footnote and the way back) scrolls to its
 * target in this message: every message numbers its footnotes from 1, so
 * the same id is in each. */
function inMessage(event: MouseEvent<HTMLAnchorElement>, id: string) {
  event.preventDefault()
  event.currentTarget.closest('.markdown')?.querySelector(`[id="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

const tags = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote', 'hr', 'strong', 'em', 'del', 'sub', 'sup', 'section']
const tableTags = ['thead', 'tbody', 'tr', 'th', 'td']

const components: Components = {
  ...Object.fromEntries([...tags, ...tableTags].map((t) => [t, plain(t)])),
  table: ({ children }) => <table>{children}</table>,
  // Streamdown's own pre marks its code as a block (data-block), which
  // sends it here rather than to inlineCode.
  code: ({ className, children }) => {
    const language = /language-([\w-]+)/.exec(className ?? '')?.[1]
    const code = flatten(children).replace(/\n$/, '')
    if (language === 'mermaid') return <MermaidBlock code={code} />
    if (language === 'ollupi-card') return <GenerativeCardBlock code={code} />
    return <CodeBlock code={code} label={language} />
  },
  // Inline code that names a workspace file links to it.
  inlineCode: ({ children }) => (
    <ReplyPath text={flatten(children)}>
      <code>{children}</code>
    </ReplyPath>
  ),
  a: Link,
  img: Image,
}

/** The workspace file a text is, when it is one: rootPath is the
 * workspace's folder (empty when only its environment names it), path the
 * file's within it. version is bumped to read its images again. */
type MarkdownFile = { workspaceId: string; environmentId?: string; rootPath: string; path: string; version?: number }

const InFile = createContext<{ workspaceId: string; environmentId?: string; rootPath: string; folder: string; version: number } | undefined>(undefined)

/** Footnote links keep their ids and labels, which screen readers follow. */
function Link({ href, children, node: _node, className: _className, ...props }: ComponentProps<'a'> & ExtraProps) {
  const file = useContext(InFile)
  // A conversation a message names (#thread-<id>) opens in the app.
  const thread = threadLink(href)
  if (thread) {
    return (
      <a {...props} href={href} target={undefined} rel={undefined} onClick={(e) => (e.preventDefault(), void openThread(thread))}>
        {children}
      </a>
    )
  }
  if (href?.startsWith('#')) {
    return (
      <a {...props} href={href} target={undefined} rel={undefined} onClick={(e) => inMessage(e, decodeURIComponent(href.slice(1)))}>
        {children}
      </a>
    )
  }
  // A link to a workspace file opens it; any other, in the browser.
  const path = !href ? undefined : file ? linkedPath(href, file.folder, file.rootPath) : /^[a-z][\w+.-]*:/i.test(href) ? undefined : safeDecode(href)
  return (
    <ReplyPath
      text={path}
      fallback={
        <a href={href} target="_blank" rel="noreferrer">
          {children}
        </a>
      }
    >
      {children}
    </ReplyPath>
  )
}

/** An image or video a workspace file or agent reply shows from the
 * workspace is read through the gateway; a missing one leaves its
 * description. Any other URL loads as it is. */
function Image({ src, alt, node: _node, className: _className, ...props }: ComponentProps<'img'> & ExtraProps) {
  const file = useContext(InFile)
  const workspace = useContext(ThreadWorkspace)
  const m = useT()
  const [open, setOpen] = useState(false)
  const workspaceId = file?.workspaceId ?? workspace?.id
  const environmentId = file?.environmentId ?? workspace?.environmentId
  const rootPath = file?.rootPath ?? workspace?.rootPath ?? ''
  const folder = file?.folder ?? ''
  const version = file?.version ?? 0
  const path = workspaceId && typeof src === 'string' ? linkedPath(src, folder, rootPath) : undefined
  const connected = useConnection((s) => s.gateway === 'connected')
  const [read, setRead] = useState<{ path: string; media: { kind: 'image' | 'video'; url: string } | undefined }>()
  useEffect(() => {
    if (!workspaceId || !path || isVideoPath(path)) return
    let live = true
    let shown: string | undefined
    void readMedia(workspaceId, path, environmentId, version > 0).then((media) => {
      if (!live) return media && URL.revokeObjectURL(media.url)
      shown = media?.url
      setRead({ path, media })
    })
    return () => {
      live = false
      if (shown) URL.revokeObjectURL(shown)
    }
  }, [workspaceId, environmentId, version, path, connected])
  if (!path) {
    if (typeof src === 'string' && isVideoPath(src)) {
      return <video src={src} controls playsInline preload="metadata" className="max-h-110 max-w-full rounded-xl bg-surface" aria-label={alt} />
    }
    return <img {...props} src={src} alt={alt ?? ''} loading="lazy" decoding="async" className="max-h-110 max-w-full rounded-xl object-contain" />
  }
  if (workspaceId && isVideoPath(path)) {
    return <CachedVideo key={path} name={alt || path} path={path} workspaceId={workspaceId} environmentId={environmentId} refresh={version > 0} />
  }
  if (read?.path !== path) return null
  if (!read.media) return <span className="text-fg-subtle">{alt || path}</span>
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="block max-w-full cursor-zoom-in overflow-hidden rounded-xl focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
      >
        <img {...props} src={read.media.url} alt={alt ?? path} loading="lazy" decoding="async" className="max-h-110 max-w-full rounded-xl object-contain" />
      </button>
      {open && (
        <Dialog onClose={() => setOpen(false)} title={alt || path} wide closeLabel={m.common.close}>
          <img src={read.media.url} alt={alt} className="mx-auto max-h-[75vh] rounded-xl object-contain" />
        </Dialog>
      )}
    </>
  )
}

const remarkPlugins = [...Object.values(defaultRemarkPlugins), remarkCjkAutolink]
/** A file's own links and images are relative to its folder, which harden
 * rewrites against the page (./a.png to /a.png) or blocks (a.png); sanitize
 * still keeps out what is unsafe. */
const { harden: _harden, ...fileRehype } = defaultRehypePlugins
const fileRehypePlugins = Object.values(fileRehype)

export const Markdown = memo(function Markdown({ text, streaming = false, file }: { text: string; streaming?: boolean; file?: MarkdownFile }) {
  const threadWorkspace = useContext(ThreadWorkspace)
  const m = useT().conversation.markdown
  const remarkRehypeOptions = useMemo(() => ({ footnoteLabel: m.footnotes, footnoteBackLabel: m.footnoteBack }), [m])
  const workspaceId = file?.workspaceId
  const environmentId = file?.environmentId
  const rootPath = file?.rootPath ?? ''
  const folder = file?.path.includes('/') ? file.path.slice(0, file.path.lastIndexOf('/')) : ''
  const version = file?.version ?? 0
  const inFile = useMemo(() => (workspaceId === undefined ? undefined : { workspaceId, environmentId, rootPath, folder, version }), [workspaceId, environmentId, rootPath, folder, version])
  const allowRelativeMedia = !!(inFile || threadWorkspace)
  return (
    <InFile.Provider value={inFile}>
      <Streamdown
        className="markdown"
        mode={streaming ? 'streaming' : 'static'}
        components={components}
        controls={false}
        linkSafety={{ enabled: false }}
        remarkPlugins={remarkPlugins}
        rehypePlugins={allowRelativeMedia ? fileRehypePlugins : undefined}
        remarkRehypeOptions={remarkRehypeOptions}
      >
        {text}
      </Streamdown>
    </InFile.Provider>
  )
})

function safeDecode(href: string): string {
  try {
    return decodeURIComponent(href)
  } catch {
    return href
  }
}

function flatten(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(flatten).join('')
  return ''
}
