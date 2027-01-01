import { GenerativeCard, type CardDetails, type CardSchema } from '@ollupi/ui'
import { useMemo } from 'react'
import { useIsCodeFenceIncomplete } from 'streamdown'
import { suggestDraft } from '../../domains/drafts'
import { useOpenThreadId } from '../../domains/navigation'
import { useT } from '../../i18n'
import { CodeBlock, CopyButton } from './CodeBlock'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseDetails(value: unknown): CardDetails | undefined {
  if (!isRecord(value)) return undefined
  if (typeof value.summary !== 'string' || typeof value.content !== 'string') return undefined
  return { summary: value.summary, content: value.content }
}

/** Parses and validates a JSON string from an ```ollupi-card code fence into a CardSchema. */
export function parseCardSchema(raw: string): CardSchema | undefined {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    try {
      // Models occasionally leave trailing commas before closing braces/brackets.
      parsed = JSON.parse(raw.replace(/,(\s*[}\]])/g, '$1'))
    } catch {
      return undefined
    }
  }
  if (!isRecord(parsed)) return undefined
  const { type, payload } = parsed
  if (typeof type !== 'string' || !isRecord(payload)) return undefined

  const id = typeof parsed.id === 'string' && parsed.id.length > 0 ? parsed.id : 'card'
  const title = typeof parsed.title === 'string' ? parsed.title : undefined
  const details = parseDetails(parsed.details)

  switch (type) {
    case 'metric': {
      if (typeof payload.value !== 'string' && typeof payload.visual !== 'object') return undefined
      return { id, type: 'metric', title, details, payload: payload as unknown as Extract<CardSchema, { type: 'metric' }>['payload'] }
    }
    case 'status_digest': {
      if (typeof payload.headline !== 'string' || !Array.isArray(payload.highlights)) return undefined
      return { id, type: 'status_digest', title, details, payload: payload as unknown as Extract<CardSchema, { type: 'status_digest' }>['payload'] }
    }
    case 'comparison': {
      if (!Array.isArray(payload.items) || !Array.isArray(payload.dimensions)) return undefined
      return { id, type: 'comparison', title, details, payload: payload as unknown as Extract<CardSchema, { type: 'comparison' }>['payload'] }
    }
    case 'timeline': {
      if (!Array.isArray(payload.steps)) return undefined
      return { id, type: 'timeline', title, details, payload: payload as unknown as Extract<CardSchema, { type: 'timeline' }>['payload'] }
    }
    case 'chart': {
      if (typeof payload.headline !== 'string' || !Array.isArray(payload.points)) return undefined
      return { id, type: 'chart', title, details, payload: payload as unknown as Extract<CardSchema, { type: 'chart' }>['payload'] }
    }
    case 'world_clock': {
      if (typeof payload.primaryTime !== 'string' || typeof payload.primaryCity !== 'string') return undefined
      return { id, type: 'world_clock', title, details, payload: payload as unknown as Extract<CardSchema, { type: 'world_clock' }>['payload'] }
    }
    case 'entity_grid': {
      if (!Array.isArray(payload.items)) return undefined
      return { id, type: 'entity_grid', title, details, payload: payload as unknown as Extract<CardSchema, { type: 'entity_grid' }>['payload'] }
    }
    default:
      return undefined
  }
}

/** Renders an ```ollupi-card fenced block as a GenerativeCard once valid JSON is ready,
 * showing a stippled breathing skeleton while streaming and falling back to CodeBlock if invalid. */
export function GenerativeCardBlock({ code }: { code: string }) {
  const m = useT()
  const threadId = useOpenThreadId()
  const incomplete = useIsCodeFenceIncomplete()
  const card = useMemo(() => (incomplete ? undefined : parseCardSchema(code)), [code, incomplete])

  if (incomplete) {
    return (
      <div
        aria-hidden
        className="my-3 flex h-40 max-w-[490px] items-center justify-center overflow-hidden rounded-[26px] bg-surface p-6"
      >
        <div className="stipple-skeleton h-full w-full rounded-2xl" />
      </div>
    )
  }

  if (!card) {
    return <CodeBlock code={code} label="ollupi-card" />
  }

  const wide = card.type === 'comparison' || card.type === 'entity_grid'
  const onSelectPrompt = threadId ? (item: string) => suggestDraft(threadId, `继续说说「${item}」：`) : undefined

  return (
    <div className={`group relative my-3 ${wide ? 'max-w-[540px]' : 'max-w-[490px]'}`}>
      <GenerativeCard card={card} onSelectPrompt={onSelectPrompt} />
      <div className="absolute top-3 right-3 opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100">
        <CopyButton text={code} label={m.conversation.timeline.copyMessage} />
      </div>
    </div>
  )
}
