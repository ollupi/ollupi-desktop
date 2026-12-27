import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({}))

const { paged } = await import('./snapshots')
const { reads, BrowserAutomation } = await import('./automation')
const { Permissions } = await import('./permissions')
const { BrowserTabs } = await import('./tabs')

describe('browser identity', () => {
  it('never reads a replacement profile’s tab after awaiting navigation', async () => {
    const tabs = new BrowserTabs(new Permissions('unused'))
    tabs.setScope('one')
    const automation = new BrowserAutomation(tabs)
    vi.spyOn(tabs, 'open').mockImplementation(async () => { tabs.setScope('two') })
    const read = vi.spyOn(tabs, 'tab')
    const pending = automation.act('shared', 'navigate', { url: 'https://example.org' }, undefined, [])
    await expect(pending).rejects.toThrow('Browser profile changed')
    expect(read).not.toHaveBeenCalled()
  })

  it('keeps work across a reconnect but invalidates it on a round trip', () => {
    const tabs = new BrowserTabs(new Permissions('unused'))
    tabs.setScope('one')
    const check = tabs.guardScope()
    tabs.setScope('one')
    expect(check).not.toThrow()
    tabs.setScope('two')
    tabs.setScope('one')
    expect(check).toThrow('Browser profile changed')
  })
})

describe('paged', () => {
  it('keeps a short snapshot whole', () => {
    expect(paged('- a\n- b', 100)).toEqual(['- a\n- b'])
  })

  it('cuts a long one at line ends, every page within the size', () => {
    const lines = Array.from({ length: 10 }, (_, i) => `- text: line ${i}`)
    const pages = paged(lines.join('\n'), 40)
    expect(pages.join('\n')).toBe(lines.join('\n'))
    for (const page of pages) expect(page.length).toBeLessThanOrEqual(40)
    expect(pages.every((p) => p.split('\n').every((l) => lines.includes(l)))).toBe(true)
  })

  it('cuts a line longer than a page into pieces', () => {
    const pages = paged(`- a\n${'x'.repeat(25)}\n- b`, 10)
    expect(pages).toEqual(['- a', 'xxxxxxxxxx', 'xxxxxxxxxx', 'xxxxx\n- b'])
  })
})

describe('reads', () => {
  it('reads the page back after an action that changes it', () => {
    expect(reads({}, 'click')).toBe(true)
    expect(reads({}, 'type')).toBe(true)
  })

  it('leaves a paste unanswered unless it asks', () => {
    expect(reads({}, 'paste')).toBe(false)
    expect(reads({ snapshot: true }, 'paste')).toBe(true)
  })

  it('takes snapshot for any action', () => {
    expect(reads({ snapshot: false }, 'click')).toBe(false)
    expect(reads({ snapshot: true }, 'scroll')).toBe(true)
  })
})
