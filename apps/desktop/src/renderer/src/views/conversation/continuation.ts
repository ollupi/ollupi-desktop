import type { ItemRow, TurnRow } from '@ollupi/protocol'

// A limit still allows a closing answer, so the gateway can mark the turn
// completed. Only trust the runtime notice, never the assistant's wording.
export function continuationReason(turn: Pick<TurnRow, 'status' | 'error'>, items: Pick<ItemRow, 'type' | 'text'>[]) {
  if (turn.status === 'interrupted') return 'stopped'
  if (turn.status === 'failed') {
    if (turn.error?.includes('compaction: the model returned neither a tool call nor an answer')) return 'emptySummary'
    return 'failed'
  }
  if (turn.status !== 'completed') return
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i]!
    if (item.type === 'userMessage') break
    if (item.type === 'notice' && /^\[runtime\] Tool use has stopped: reached the (model|tool) call limit \(\d+\)\./.test(item.text ?? '')) return 'limit'
  }
}
