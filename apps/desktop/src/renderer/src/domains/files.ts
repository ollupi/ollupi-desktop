// A workspace's files as the Files panel shows them, read where the
// workspace is, through ollupi: the window may run on another machine than
// the workspace. Paths are relative to the workspace root.

import { ErrorCode, type FileEntryRow, type FilePreviewRow } from '@ollupi/protocol'
import { RpcError } from '@ollupi/client'
import { cachedMedia, forgetMedia } from './mediaCache'
import { gateway, useConnection } from '../gateway/connection'
import { gatewayFetch, gatewayPath } from '../gateway/http'
import { run } from '../gateway/run'
import { desktop } from '../platform/desktop'

/** Opens a path of this Mac (the app's own data and logs) in the app the
 * system gives it. */
export function openPath(path: string): Promise<void | undefined> {
  return run((e) => e.files.open, () => desktop.openPath(path))
}

export function readFolder(workspaceId: string, path: string, environmentId?: string): Promise<FileEntryRow[] | undefined> {
  return run((e) => e.files.list, async () => (await gateway().call('workspace/listFiles', { workspaceId, path, environmentId })).data)
}

const IMAGE_EXT = /\.(?:png|jpe?g|gif|webp|svg)$/i
const VIDEO_EXT = /\.(?:mp4|m4v|webm|mov)$/i

export function isImagePath(path: string): boolean {
  return IMAGE_EXT.test(path.split(/[?#]/, 1)[0] ?? path)
}

export function isVideoPath(path: string): boolean {
  return VIDEO_EXT.test(path.split(/[?#]/, 1)[0] ?? path)
}

/** A file as the preview shows it: the start of its text, or an image, a
 * video, or a PDF read whole, or none of these. */
export type FilePreview =
  | { kind: 'text'; size: number; text: string; truncated: boolean }
  | { kind: 'image'; size: number; url: string }
  | { kind: 'video'; size: number; url: string }
  | { kind: 'pdf'; size: number; data: Uint8Array<ArrayBuffer> }
  | { kind: 'binary'; size: number }

export function readPreview(workspaceId: string, path: string, environmentId?: string, refresh = false): Promise<FilePreview | undefined> {
  return run((e) => e.files.read, async () => {
    if (useConnection.getState().gateway !== 'connected' && (isImagePath(path) || isVideoPath(path))) {
      const blob = await cachedMedia(filePath(workspaceId, path, environmentId), { offline: true })
      return { kind: isVideoPath(path) ? 'video' : 'image', size: blob.size, url: URL.createObjectURL(blob) } as FilePreview
    }
    const backend = useConnection.getState().backend
    const f = await gateway().call('workspace/readFile', { workspaceId, path, environmentId })
    if (backend !== useConnection.getState().backend) return
    return previewOf(workspaceId, path, f, environmentId, refresh)
  })
}

async function previewOf(workspaceId: string, path: string, f: FilePreviewRow, environmentId?: string, refresh = false): Promise<FilePreview> {
  if (f.kind === 'video' || (f.kind === 'binary' && isVideoPath(path))) {
    return { kind: 'video', size: f.size, url: URL.createObjectURL(await cachedMedia(filePath(workspaceId, path, environmentId), { size: f.size, refresh })) }
  }
  switch (f.kind) {
    case 'text':
      return { kind: 'text', size: f.size, text: f.text ?? '', truncated: !!f.truncated }
    case 'image':
      return { kind: 'image', size: f.size, url: URL.createObjectURL(await cachedMedia(filePath(workspaceId, path, environmentId), { size: f.size, refresh })) }
    case 'pdf':
      return { kind: 'pdf', size: f.size, data: new Uint8Array(await (await gatewayFetch(filePath(workspaceId, path, environmentId))).arrayBuffer()) }
  }
  return { kind: 'binary', size: f.size }
}

/** Lets go of what a preview holds: an image's or video's object URL. */
export function releasePreview(f: FilePreview | undefined): void {
  if (f?.kind === 'image' || f?.kind === 'video') URL.revokeObjectURL(f.url)
}

function filePath(workspaceId: string, path: string, environmentId?: string): string {
  const url = gatewayPath('workspaceFile', { workspace: workspaceId, path })
  const query = environmentId ? '?' + new URLSearchParams({ environmentId }).toString() : ''
  return url + query
}

/** An image or video a Markdown reply or file in the workspace shows, as an
 * object URL, read quietly: one that is missing, too large or not media is
 * no failure. The caller revokes the URL. */
export async function readMedia(workspaceId: string, path: string, environmentId?: string, refresh = false): Promise<{ kind: 'image' | 'video'; url: string } | undefined> {
  const backend = useConnection.getState().backend
  const url = filePath(workspaceId, path, environmentId)
  try {
    const offline = useConnection.getState().gateway !== 'connected'
    const video = isVideoPath(path)
    let size: number | undefined
    if (!offline) {
      const f = await gateway().call('workspace/readFile', { workspaceId, path, environmentId })
      if (backend !== useConnection.getState().backend) return
      if (video ? !['video', 'binary'].includes(f.kind) : f.kind !== 'image') {
        forgetMedia(url)
        return
      }
      size = f.size
    }
    const blob = await cachedMedia(url, { offline, size, refresh })
    return { kind: video ? 'video' : 'image', url: URL.createObjectURL(blob) }
  } catch (err) {
    if (backend === useConnection.getState().backend && err instanceof RpcError &&
      (err.code === ErrorCode.notFound || err.code === ErrorCode.forbidden)) forgetMedia(url)
    return undefined
  }
}

export async function readImage(workspaceId: string, path: string, environmentId?: string): Promise<string | undefined> {
  const m = await readMedia(workspaceId, path, environmentId)
  if (!m) return undefined
  if (m.kind !== 'image') {
    URL.revokeObjectURL(m.url)
    return undefined
  }
  return m.url
}
