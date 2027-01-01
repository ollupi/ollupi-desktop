import { describe, expect, it } from 'vitest'
import { parseCardSchema } from './GenerativeCardBlock'

describe('parseCardSchema', () => {
  it('parses a valid metric card', () => {
    const card = parseCardSchema(
      JSON.stringify({
        id: 'split-1',
        type: 'metric',
        payload: { value: '$55.20', label: 'each, with the tip' },
      }),
    )
    expect(card).toEqual({
      id: 'split-1',
      type: 'metric',
      title: undefined,
      details: undefined,
      payload: { value: '$55.20', label: 'each, with the tip' },
    })
  })

  it('preserves optional collapsible details', () => {
    const card = parseCardSchema(
      JSON.stringify({
        type: 'metric',
        payload: { value: '$55.20', label: 'each' },
        details: { summary: 'Calculation', content: '184 * 1.2 / 4' },
      }),
    )
    expect(card?.details).toEqual({ summary: 'Calculation', content: '184 * 1.2 / 4' })
  })

  it('parses a valid status_digest card', () => {
    const card = parseCardSchema(
      JSON.stringify({
        type: 'status_digest',
        payload: {
          status: 'ok',
          headline: 'All 3 checks passed',
          highlights: [{ label: 'Site', detail: '200 OK' }],
        },
      }),
    )
    expect(card?.type).toBe('status_digest')
    expect(card?.id).toBe('card')
  })

  it('parses valid comparison and timeline cards', () => {
    const comparison = parseCardSchema(
      JSON.stringify({
        type: 'comparison',
        payload: { items: [{ id: 'a', name: 'A' }], dimensions: [{ label: 'Cost', values: { a: '$10' } }] },
      }),
    )
    const timeline = parseCardSchema(
      JSON.stringify({
        type: 'timeline',
        payload: { steps: [{ timeOrStep: '10:00', title: 'Start' }] },
      }),
    )
    expect(comparison?.type).toBe('comparison')
    expect(timeline?.type).toBe('timeline')
  })

  it('parses chart, world_clock, and entity_grid cards', () => {
    const chart = parseCardSchema(
      JSON.stringify({
        type: 'chart',
        payload: { kind: 'bar', headline: '+42%', points: [{ label: 'Mon', value: 10 }] },
      }),
    )
    const clock = parseCardSchema(
      JSON.stringify({
        type: 'world_clock',
        payload: { primaryTime: '4:12 AM', primaryCity: 'Tokyo' },
      }),
    )
    const grid = parseCardSchema(
      JSON.stringify({
        type: 'entity_grid',
        payload: { items: [{ title: 'Cafe A' }] },
      }),
    )
    expect(chart?.type).toBe('chart')
    expect(clock?.type).toBe('world_clock')
    expect(grid?.type).toBe('entity_grid')
  })

  it('returns undefined for invalid JSON or unknown card types', () => {
    expect(parseCardSchema('{broken')).toBeUndefined()
    expect(parseCardSchema(JSON.stringify({ type: 'unknown', payload: {} }))).toBeUndefined()
    expect(parseCardSchema(JSON.stringify({ type: 'metric', payload: {} }))).toBeUndefined()
  })

  it('tolerates trailing commas in LLM JSON output', () => {
    const card = parseCardSchema(`{
      "type": "metric",
      "payload": {
        "value": "$42.00",
        "label": "each",
      },
    }`)
    expect(card?.type).toBe('metric')
    if (card?.type === 'metric') {
      expect(card.payload.value).toBe('$42.00')
    }
  })
})
