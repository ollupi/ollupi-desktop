import { errorMessage } from '@ollupi/client'
import type { BrowserFile } from '../../shared/ipc'
import { normalize } from './address'
import { type Size } from './playwright'

export const PARTITION = 'persist:browser'
export const LOAD_TIMEOUT = 15_000
/** The size a tab off screen is laid out at when no panel has been shown. */
export const PANEL_SIZE: Size = { width: 1280, height: 800 }

/** An action that cannot be done, worded for the agent: a stale ref, no
 * page open. */
export class Refusal extends Error {
  override name = 'Refusal'
}

/** How an action ran: the text the agent reads, and the files it made. */
export interface Done {
  text: string
  files?: BrowserFile[]
}

/** The host a permission question is about, port included; '' when the
 * address is not one. */
export function hostOf(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return ''
  }
}

export function address(url: string): string {
  try {
    return normalize(url)
  } catch (err) {
    throw new Refusal(errorMessage(err))
  }
}

export function text(args: Record<string, unknown>, key: string): string {
  const v = args[key]
  if (typeof v !== 'string' || !v) throw new Refusal(`${key} is required`)
  return v
}
