import { activeTurn } from '@ollupi/core'
import { type ItemRow, type PermissionSettings } from '@ollupi/protocol'
import { gateway, identity } from '../../gateway/connection'
import { run } from '../../gateway/run'
import { attachmentFile } from '../attachments'
import { reopenDraft } from '../drafts'
import { timelineFor } from './timeline'

async function stopActive(threadId: string): Promise<void> {
  const t = timelineFor(threadId)
  const running = t && activeTurn(t)
  if (running) await gateway().call('turn/interrupt', { threadId, turnId: running.id })
}

export function interrupt(threadId: string): Promise<void | undefined> {
  return run((e) => e.thread.stop, async () => {
    await stopActive(threadId)
  })
}

/** Takes the thread's latest message back to write it again: a turn still
 * running stops, as Stop does, and the message, its text and its files,
 * goes back in the thread's box. The one that was sent stays in the
 * history; sending the box is a new message. */
export function editMessage(threadId: string, message: ItemRow): Promise<void | undefined> {
  return run((e) => e.thread.edit, async () => {
    const owner = identity()
    await stopActive(threadId)
    if (owner !== identity()) return
    const files = await Promise.all((message.attachments ?? []).map((a) => attachmentFile(threadId, a)))
    if (owner === identity()) reopenDraft(threadId, message.text ?? '', files)
  })
}

export function updateThreadPermissions(threadId: string, settings: PermissionSettings): Promise<boolean> {
  return run((e) => e.thread.permissions, async () => {
    // thread/changed brings the new row to the thread and the list.
    await gateway().call('thread/updatePermissions', { threadId, ...settings })
    return true
  }).then(Boolean)
}
