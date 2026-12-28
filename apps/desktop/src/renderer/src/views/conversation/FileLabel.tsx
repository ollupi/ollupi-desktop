import { File, FileCode, FileImage, FileSpreadsheet, FileText, FileVideo } from 'lucide-react'
import { isImagePath, isVideoPath } from '../../domains/files'

function iconFor(name: string) {
  if (isImagePath(name)) return FileImage
  if (isVideoPath(name)) return FileVideo
  if (/\.(csv|tsv|xlsx?|ods)$/i.test(name)) return FileSpreadsheet
  if (/\.(mdx?|markdown|txt|pdf|docx?|rtf)$/i.test(name)) return FileText
  if (/\.(py|[jt]sx?|json|html|css|sh|rs|go|swift|ya?ml)$/i.test(name)) return FileCode
  return File
}

export function FileIcon({ name, size = 16 }: { name: string; size?: number }) {
  const Icon = iconFor(name)
  return <Icon size={size} aria-hidden className="shrink-0 text-fg-muted" />
}

/** Keep short extensions visible when the name has to give way. */
export function FileName({ name }: { name: string }) {
  const dot = name.lastIndexOf('.')
  const split = dot > 0 && /^[a-z0-9]{1,8}$/i.test(name.slice(dot + 1))
  return (
    <span className="flex min-w-0">
      <span className="truncate">{split ? name.slice(0, dot) : name}</span>
      {split && <span className="shrink-0">{name.slice(dot)}</span>}
    </span>
  )
}
