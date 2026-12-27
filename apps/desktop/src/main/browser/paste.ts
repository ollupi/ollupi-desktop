import type { ElementHandle, Page } from 'playwright-core'
import { Refusal } from './support'

/** What a paste put in and how much of it: a line a call answers with when
 * the page is not read back. */
export interface Paste {
  chars: number
  blocks: number
}

/** Puts text into a field as a paste does, in one go: the page's own paste
 * handler first, as a rich-text editor takes the clipboard, then the
 * browser's insertion, for a field that handles no paste event. html gives
 * the same text as markup, which an editor that takes rich text keeps as
 * headings, bold, lists and links. A field that takes none of it is
 * refused, as the agent's to read. */
export async function pasted(page: Page, field: ElementHandle<Element>, value: string, html?: string): Promise<Paste> {
  const before = await fieldText(field)
  await field.evaluate(
    (el, { value, html }) => {
      const data = new DataTransfer()
      data.setData('text/plain', value)
      if (html) data.setData('text/html', html)
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    },
    { value, html },
  )
  if (!(await settles(field, before))) {
    await field.evaluate(putCaretAtEnd)
    await page.keyboard.insertText(value)
    if (!(await settles(field, before))) {
      throw new Refusal('the field did not take the text; click it first, or name its ref in the snapshot')
    }
  }
  return { chars: value.length, blocks: blocks(value) }
}

/** How many blocks of text a text has: what a rich-text editor makes of it,
 * one paragraph or heading per line that is not blank. */
export function blocks(value: string): number {
  return value.split(/\n+/).filter((line) => line.trim()).length
}

/** A field's text as a person would read it: an input's value, or an
 * editable's text. */
function fieldText(field: ElementHandle<Element>): Promise<string> {
  return field.evaluate((el) => ('value' in el && typeof el.value === 'string' ? el.value : ((el as HTMLElement).innerText ?? '')))
}

/** Whether the field's text changed within a moment: a page that takes the
 * text may tell its editor so asynchronously. */
async function settles(field: ElementHandle<Element>, before: string): Promise<boolean> {
  const deadline = Date.now() + 2_000
  for (;;) {
    if ((await fieldText(field)) !== before) return true
    if (Date.now() >= deadline) return false
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}

/** The caret at the field's end, where a paste puts its text. */
function putCaretAtEnd(el: Element): void {
  if (!(el instanceof HTMLElement)) return
  el.focus()
  const input = el as HTMLInputElement | HTMLTextAreaElement
  if (typeof input.value === 'string' && typeof input.setSelectionRange === 'function') {
    input.setSelectionRange(input.value.length, input.value.length)
    return
  }
  const range = document.createRange()
  range.selectNodeContents(el)
  range.collapse(false)
  const selection = document.getSelection()
  if (!selection) return
  selection.removeAllRanges()
  selection.addRange(range)
}
