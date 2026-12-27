import type { Attachment } from '@ollupi/protocol'
import { Spinner } from '@ollupi/ui'
import { CirclePlay, RotateCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { readAttachment } from '../../domains/attachments'
import { readMedia } from '../../domains/files'
import { useT } from '../../i18n'

type Source = { workspaceId: string; environmentId?: string; path: string; refresh?: boolean; threadId?: never; attachment?: never }
  | { threadId: string; attachment: Attachment; workspaceId?: never; environmentId?: never; path?: never; refresh?: never }

// Loading a workspace video requires the entire file. Wait for an explicit
// play request, even if the conversation mounts many video rows together.
export function CachedVideo({ name, ...source }: Source & { name: string }) {
  const [url, setUrl] = useState<string>()
  const [status, setStatus] = useState<'idle' | 'loading' | 'failed'>('idle')
  const m = useT()
  const { workspaceId, environmentId, path, refresh, threadId, attachment: file } = source
  useEffect(() => {
    if (status !== 'loading') return
    let live = true
    let shown: string | undefined
    async function read() {
      if (threadId && file) return URL.createObjectURL(await readAttachment(threadId, file))
      if (workspaceId && path) return (await readMedia(workspaceId, path, environmentId, refresh))?.url
    }
    void read().catch(() => undefined).then((value) => {
      if (!live) {
        if (value) URL.revokeObjectURL(value)
        return
      }
      if (!value) return setStatus('failed')
      shown = value
      setUrl(value)
    })
    return () => {
      live = false
      if (shown) URL.revokeObjectURL(shown)
    }
  }, [status, workspaceId, environmentId, path, refresh, threadId, file])
  if (url) return <video src={url} controls playsInline autoPlay className="max-h-110 max-w-full self-start rounded-xl bg-surface" aria-label={name} />
  return (
    <button type="button" disabled={status === 'loading'} onClick={() => setStatus('loading')}
      className="inline-flex max-w-full items-center gap-2 self-start rounded-xl bg-surface px-3 py-2 text-ui text-fg hover:bg-hover focus-visible:ring-3 focus-visible:ring-focus">
      {status === 'loading' ? <Spinner size={16} /> : status === 'failed' ? <RotateCw size={16} /> : <CirclePlay size={18} />}
      <span className="truncate">{status === 'failed' ? m.common.retry + ' · ' : ''}{name}</span>
    </button>
  )
}
