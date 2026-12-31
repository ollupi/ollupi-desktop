import { GenerativeCard, type CardSchema } from '@ollupi/ui'
import { useMemo } from 'react'
import { useIsCodeFenceIncomplete } from 'streamdown'
import { CodeBlock } from './CodeBlock'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Parses and validates a JSON string from an ```ollupi-card code fence into a CardSchema. */
export function parseCardSchema(raw: string): CardSchema | undefined {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return undefined
  }
  if (!isRecord(parsed)) return undefined
  const { type, payload } = parsed
  if (typeof type !== 'string' || !isRecord(payload)) return undefined

  const id = typeof parsed.id === 'string' && parsed.id.length > 0 ? parsed.id : 'card'
  const title = typeof parsed.title === 'string' ? parsed.title : undefined

  switch (type) {
    case 'metric': {
      if (typeof payload.value !== 'string' && typeof payload.visual !== 'object') return undefined
      return { id, type: 'metric', title, payload: payload as unknown as Extract<CardSchema, { type: 'metric' }>['payload'] }
    }
    case 'status_digest': {
      if (typeof payload.headline !== 'string' || !Array.isArray(payload.highlights)) return undefined
      return { id, type: 'status_digest', title, payload: payload as unknown as Extract<CardSchema, { type: 'status_digest' }>['payload'] }
    }
    case 'comparison': {
      if (!Array.isArray(payload.items) || !Array.isArray(payload.dimensions)) return undefined
      return { id, type: 'comparison', title, payload: payload as unknown as Extract<CardSchema, { type: 'comparison' }>['payload'] }
    }
    case 'timeline': {
      if (!Array.isArray(payload.steps)) return undefined
      return { id, type: 'timeline', title, payload: payload as unknown as Extract<CardSchema, { type: 'timeline' }>['payload'] }
    }
    case 'chart': {
      if (typeof payload.headline !== 'string' || !Array.isArray(payload.points)) return undefined
      return { id, type: 'chart', title, payload: payload as unknown as Extract<CardSchema, { type: 'chart' }>['payload'] }
    }
    case 'world_clock': {
      if (typeof payload.primaryTime !== 'string' || typeof payload.primaryCity !== 'string') return undefined
      return { id, type: 'world_clock', title, payload: payload as unknown as Extract<CardSchema, { type: 'world_clock' }>['payload'] }
    }
    case 'entity_grid': {
      if (!Array.isArray(payload.items)) return undefined
      return { id, type: 'entity_grid', title, payload: payload as unknown as Extract<CardSchema, { type: 'entity_grid' }>['payload'] }
    }
    default:
      return undefined
  }
}

/** Renders an ```ollupi-card fenced block as a GenerativeCard once valid JSON is ready,
 * showing a stippled breathing skeleton while streaming and falling back to CodeBlock if invalid. */
export function GenerativeCardBlock({ code }: { code: string }) {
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

  return (
    <div className="my-3 max-w-[490px]">
      <GenerativeCard card={card} />
    </div>
  )
}
