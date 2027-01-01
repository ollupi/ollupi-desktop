// The message box. It knows nothing about threads: the screen says which
// draft the box holds, decides what submitting means, and whether a turn is
// running. Files picked, pasted or dropped on it go with the message. The
// draft itself is kept by domain/drafts, so it outlives the box: switching
// conversations and coming back leaves the text where it was.

import { AutoTextarea, Button, cn, IconButton, useTooltip } from '@ollupi/ui'
import { ArrowUp, ListEnd, Paperclip, Square, X } from 'lucide-react'
import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent, type ReactNode } from 'react'
import type { DraftAttachment } from '../../domains/attachments'
import { addDraftFiles, removeDraftAttachment, sentDraft, setDraftText, useDraft, useDraftFocus } from '../../domains/drafts'
import type { Message, SendMode } from '../../domains/conversation'
import { useModels } from '../../domains/models'
import { go } from '../../domains/navigation'
import { useConnection } from '../../gateway/connection'
import { useLocale, useT } from '../../i18n'
import { fileSize } from '../../i18n/format'
import { RoamingWolf } from '../common/wolf/WolfCanvas'
import { FileIcon, FileName } from './FileLabel'
import type { TurnStatus } from './activity'

interface ComposerProps {
  /** The draft this box holds and writes to: a conversation's, or the
   * workspace’s new-conversation draft. */
  draft: string
  placeholder: string
  running?: boolean
  /** The wolf's live pose & status capsule (replaces the standalone bottom StatusLine). */
  wolfStatus?: TurnStatus
  onWolfStatusClick?: () => void
  answering?: boolean
  disabled?: boolean
  /** Resolves true when the message was accepted, which clears the box. */
  onSubmit(message: Message, mode: SendMode): Promise<boolean>
  onStop?(): void
  /** Controls on the toolbar's left (model, workspace...). */
  toolbar?: ReactNode
}

/** The two ways to send while a turn runs: into it, or after it. */
const actionButton =
  'flex size-9 items-center justify-center gap-1 rounded-full @xl:w-auto @xl:rounded-lg @xl:px-3 text-ui font-semibold transition duration-100 ease-standard active:scale-95 focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none disabled:opacity-25'

/** A choice on the box's toolbar (environment, workspace, model, approval
 * policy): a small button on the sheet's colour, set on the box's stone. */
export const chip =
  'relative flex h-8 max-w-72 min-w-0 shrink items-center cursor-pointer rounded-lg px-2 text-small font-medium text-fg-muted transition-colors duration-100 ease-standard hover:bg-canvas hover:text-fg active:scale-95 focus-within:ring-3 focus-within:ring-focus'

export function Composer({ draft, placeholder, running, answering, wolfStatus, onWolfStatusClick, disabled, onSubmit, onStop, toolbar }: ComposerProps) {
  const { text, attachments } = useDraft(draft)
  const [sending, setSending] = useState(false)
  const [dragging, setDragging] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const m = useT()
  const t = m.conversation.composer
  const sendTip = useTooltip({ label: t.send, hint: t.sendHint })
  const interjectTip = useTooltip({ label: t.interject, hint: t.interjectHint })
  const queueTip = useTooltip({ label: t.queue, hint: t.queueHint })
  // Nothing to run a turn on. Said here rather than letting the server refuse
  // the turn in its own words: the first thing a new install meets is this
  // box, and the one thing it can do about it is add a model.
  const synced = useConnection((s) => s.synced)
  const noModel = useModels((s) => s.list.length === 0) && synced
  // A draft put back after a reload or a switch, or a sent message given
  // back to edit, is there to be continued: the caret goes after it, not
  // where the browser focuses a filled box.
  const reopened = useDraftFocus(draft)
  useEffect(() => {
    const box = input.current
    if (!box) return
    box.focus()
    box.setSelectionRange(box.value.length, box.value.length)
  }, [draft, reopened])

  const attach = (files: Iterable<File>) => addDraftFiles(draft, files)
  const detach = (id: string) => removeDraftAttachment(draft, id)

  const blocked = (!text.trim() && attachments.length === 0) || sending || disabled || noModel
  const submit = async (mode: SendMode) => {
    const value = text.trim()
    if (blocked) return
    const owner = useConnection.getState().identity
    setSending(true)
    try {
      if (await onSubmit({ text: value, files: attachments.map((a) => a.file) }, mode)) {
        // What was typed or attached while it went stays for the next message.
        sentDraft(draft, { text, attachments }, owner)
      }
    } finally {
      setSending(false)
      input.current?.focus()
    }
  }

  const waiting = wolfStatus?.waiting
  const quiet = answering && !text && attachments.length === 0

  // A pasted image (a screenshot) is a file; pasted text stays text.
  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (e.clipboardData.files.length === 0) return
    e.preventDefault()
    attach(e.clipboardData.files)
  }
  const onDragOver = (e: DragEvent) => {
    if (disabled || !e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    setDragging(true)
  }
  const onDrop = (e: DragEvent) => {
    setDragging(false)
    if (disabled || e.dataTransfer.files.length === 0) return
    e.preventDefault()
    attach(e.dataTransfer.files)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // An IME composition (e.g. pinyin) uses Enter to pick a candidate.
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
    e.preventDefault()
    void submit(e.altKey ? 'queue' : 'steer')
  }

  return (
    <div data-composer className="relative mx-auto w-full max-w-thread shrink-0 px-6 pb-5">
      <div data-wolf-perch className="pointer-events-none absolute -top-[52px] right-10 z-10 size-[72px]">
        {!wolfStatus?.symbol && (
          <RoamingWolf
            pose={waiting || answering ? 'alert' : 'sit'}
            statusLabel={wolfStatus?.label}
            statusTone={waiting ? 'waiting' : 'normal'}
            onStatusClick={waiting ? onWolfStatusClick : undefined}
          />
        )}
      </div>
      <div
        onDragOver={onDragOver}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          // A container, so the toolbar can give way in order as the box narrows.
          'composer-surface @container relative flex flex-col gap-2.5 rounded-3xl p-3.5 pl-4.5 transition duration-160 ease-standard',
          quiet ? 'bg-surface/90 hover:bg-surface focus-within:bg-surface' : 'bg-surface',
          running && !dragging && 'running-beam',
          dragging && 'ring-3 ring-focus',
        )}
      >
        {attachments.length > 0 && (
          <ul aria-label={t.attachments} className="grid max-h-26 snap-y snap-mandatory grid-cols-1 gap-2 overflow-y-auto @min-[25rem]:grid-cols-2 @min-[40rem]:grid-cols-3 [@media(max-height:700px)]:max-h-12">
            {attachments.map((a) => (
              <li key={a.id} className="min-w-0 snap-start">
                <AttachmentChip draft={a} onRemove={() => detach(a.id)} />
              </li>
            ))}
          </ul>
        )}
        {noModel && (
          <div className="flex items-center gap-3 rounded-xl bg-canvas px-3 py-2 text-small text-fg-muted">
            <span className="min-w-0 flex-1">{t.noModel}</span>
            <Button size="sm" onClick={() => go({ kind: 'settings', tab: 'models' })}>
              {t.noModelAction}
            </Button>
          </div>
        )}
        <AutoTextarea
          ref={input}
          style={{ maxHeight: 'min(12lh, 28vh)' }}
          aria-label={t.inputLabel}
          value={text}
          placeholder={placeholder}
          disabled={disabled}
          onChange={(e) => setDraftText(draft, e.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
        />
        <div className="flex items-center gap-2">
          <IconButton label={t.attach} disabled={disabled} className="h-8 min-w-8 gap-1 rounded-full bg-canvas px-2.5" onClick={() => picker.current?.click()}>
            <Paperclip size={16} />
            {attachments.length > 2 && <span className="text-small tabular-nums">{attachments.length}</span>}
          </IconButton>
          <input
            ref={picker}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              attach(e.target.files ?? [])
              e.target.value = ''
            }}
          />
          <div className="-m-1 flex min-w-0 flex-1 flex-wrap items-center gap-2 p-1">{toolbar}</div>
          {running && onStop && (
            <IconButton label={t.stop} hint="Esc" onClick={onStop} className="size-9 bg-canvas text-fg">
              <Square size={12} fill="currentColor" />
            </IconButton>
          )}
          {running ? !quiet && (
            <>
              <button type="button" disabled={blocked} onClick={() => void submit('queue')} aria-label={t.queue} className={cn(actionButton, 'shrink-0 bg-canvas text-fg hover:text-fg-muted')} {...queueTip.trigger}>
                <ListEnd size={14} />
                {/* In a narrow box the two sends keep their icons and tooltips; the policy keeps its words. */}
                <span className="hidden @xl:inline">{t.queue}</span>
              </button>
              {queueTip.tooltip}
              <button type="button" disabled={blocked} onClick={() => void submit('steer')} aria-label={t.interject} className={cn(actionButton, 'shrink-0 bg-send text-send-fg hover:opacity-90')} {...interjectTip.trigger}>
                <ArrowUp size={16} strokeWidth={2.25} />
                <span className="hidden @xl:inline">{t.interject}</span>
              </button>
              {interjectTip.tooltip}
            </>
          ) : (
            <>
              <button
                type="button"
                aria-label={t.send}
                disabled={blocked}
                onClick={() => void submit('steer')}
                className="flex size-10 items-center justify-center rounded-full bg-send text-send-fg transition duration-100 ease-standard hover:opacity-90 active:scale-95 focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none disabled:opacity-25"
                {...sendTip.trigger}
              >
                <ArrowUp size={16} strokeWidth={2.25} />
              </button>
              {sendTip.tooltip}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function AttachmentChip({ draft, onRemove }: { draft: DraftAttachment; onRemove(): void }) {
  const m = useT()
  const locale = useLocale((s) => s.locale)
  return (
    <div className="flex h-12 items-center gap-2 rounded-xl bg-canvas px-2" title={draft.file.name}>
      {draft.preview ? (
        <img src={draft.preview} alt="" className="size-8 shrink-0 rounded-lg object-cover" />
      ) : (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface">
          <FileIcon name={draft.file.name} size={18} />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col text-small text-fg">
        <FileName name={draft.file.name} />
        <span className="text-fg-muted tabular-nums">{fileSize(locale, draft.file.size)}</span>
      </span>
      <button
        type="button"
        aria-label={m.conversation.composer.removeAttachment(draft.file.name)}
        onClick={onRemove}
        className="-mr-1 flex size-7 shrink-0 items-center justify-center rounded-full text-fg-muted hover:bg-hover hover:text-fg focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
      >
        <X size={14} />
      </button>
    </div>
  )
}
