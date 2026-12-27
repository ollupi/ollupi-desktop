import { ConnectionClosedError, RequestTimeoutError, RpcError, type OllupiClient } from '@ollupi/client'
import { activeTurn, emptyTimeline, titleFromMessage } from '@ollupi/core'
import { PROTOCOL_SHA256, ErrorCode, type ItemRow, type UserInput } from '@ollupi/protocol'
import { DRAFT_BROWSER } from '../../../../shared/ipc'
import { gateway, identity, useConnection } from '../../gateway/connection'
import { run } from '../../gateway/run'
import { attachmentFile, withMessageInput } from '../attachments'
import { workspaceDraft } from '../drafts'
import { chooseModel, go, handOverPanel, modelSent, useNavigation } from '../navigation'
import { desktop } from '../../platform/desktop'
import { timelineFor, store } from './timeline'
import { openThread } from './sync'

async function submit<T>(client: OllupiClient, call: (c: OllupiClient) => Promise<T>): Promise<T> {
  const backend = useConnection.getState().backend
  try {
    return await call(client)
  } catch (err) {
    if (!(err instanceof ConnectionClosedError || err instanceof RequestTimeoutError)) throw err
    // Retry once, only against the same server and a contract that accepts the key.
    for (let i = 0; i < 60; i++) {
      const state = useConnection.getState()
      if (state.backend !== backend) throw err
      if (state.gateway === 'connected') {
        const next = gateway()
        if (next.protocolSha256 !== PROTOCOL_SHA256) throw err
        return call(next)
      }
      await new Promise(resolve => setTimeout(resolve, 250))
    }
    throw err
  }
}

/** Starts a thread from the draft screen with its first message, which
 * also names it. */
export function startThread(workspaceId: string | undefined, { text, files }: Message, environmentId?: string): Promise<boolean> {
  return run((e) => e.thread.start, async () => {
    const { model, approval: approvalPolicy, screen } = useNavigation.getState()
    const owner = identity()
    if (!owner) throw new ConnectionClosedError('no active profile')
    const client = gateway()
    const title = titleFromMessage(text, files.map((f) => f.name))
    if (client.protocolSha256 === PROTOCOL_SHA256) {
      const threadId = crypto.randomUUID()
      let acceptedId: string = threadId
      await withMessageInput(text, files, async input => {
        if (client !== gateway() || screen !== useNavigation.getState().screen) throw new ConnectionClosedError('draft changed')
        await desktop.browser.handOver(owner.key, DRAFT_BROWSER, threadId)
        if (client.isClosed) {
          await desktop.browser.handOver(owner.key, threadId, DRAFT_BROWSER)
          throw new ConnectionClosedError('connection changed before submission')
        }
        try {
          const result = await submit(client, c => c.call('thread/start', {
            workspaceId, environmentId, title: title || undefined, approvalPolicy,
            firstMessage: { threadId, input, connection: model },
          }))
          acceptedId = result.thread.id
        } catch (err) {
          if (!(err instanceof ConnectionClosedError || err instanceof RequestTimeoutError)) {
            await desktop.browser.handOver(owner.key, threadId, DRAFT_BROWSER)
          }
          throw err
        }
      })
      if (owner !== identity()) return true
      // Another device may have started the hub first. A local tab transfer
      // failure must not cause an already accepted message to be sent again.
      if (acceptedId !== threadId) {
        await run((e) => e.thread.open, () => desktop.browser.handOver(owner.key, threadId, acceptedId))
      }
      if (identity() !== owner) return true
      modelSent(workspaceDraft(workspaceId), model)
      handOverPanel(DRAFT_BROWSER, acceptedId)
      if (screen === useNavigation.getState().screen) {
        void openThread(acceptedId)
      }
      return true
    }
    const { thread } = await client.call('thread/start', {
      workspaceId,
      environmentId,
      title: title || undefined,
    })
    if (owner !== identity()) return false
    // thread/changed has put it in the list already.
    store(thread.id, emptyTimeline(thread))
    // The policy chosen on the draft's composer, before its first turn;
    // none inherits.
    if (approvalPolicy) await gateway().call('thread/updatePermissions', { threadId: thread.id, approvalPolicy, permissions: {} })
    // The pages the draft opened are the thread's, before its agent acts.
    await desktop.browser.handOver(owner.key, DRAFT_BROWSER, thread.id)
    if (owner !== identity()) return false
    go({ kind: 'thread', threadId: thread.id })
    chooseModel(model)
    // The panel that stood beside the draft goes on beside its thread.
    handOverPanel(DRAFT_BROWSER, thread.id)
    await withMessageInput(text, files, (input) => startTurn(thread.id, input, model))
    if (identity() === owner) modelSent(workspaceDraft(workspaceId), model)
    return true
  }).then(Boolean)
}

export type SendMode = 'steer' | 'queue'

/** What the person sends: text, files, or both. */
export interface Message {
  text: string
  files: File[]
}

/** Sends a message. While a turn runs, "steer" adds it to that turn
 * (turn/steer) and "queue" makes it a new turn that starts after it; on an
 * idle thread both start a turn. A steer that loses the race with the turn
 * ending (NoActiveTurn, TurnMismatch) is sent as a new turn instead, which
 * is what the message needs. */
export function sendMessage(threadId: string, { text, files }: Message, mode: SendMode): Promise<boolean> {
  return run((e) => e.thread.send, async () => {
    const owner = identity()
    const model = useNavigation.getState().model
    await withMessageInput(text, files, async (input) => {
      const t = timelineFor(threadId)
      const running = t && activeTurn(t)
      if (running && mode === 'steer') {
        try {
          const client = gateway()
          const params = { threadId, input, expectedTurnId: running.id }
          if (client.protocolSha256 === PROTOCOL_SHA256) {
            const clientRequestId = crypto.randomUUID()
            await submit(client, c => c.call('turn/steer', { ...params, clientRequestId }))
          } else await client.call('turn/steer', params)
          return
        } catch (err) {
          const ended = err instanceof RpcError && (err.code === ErrorCode.noActiveTurn || err.code === ErrorCode.turnMismatch)
          if (!ended || identity() !== owner) throw err
          // The rejected steer may already have consumed these uploads.
          if (files.length) return withMessageInput(text, files, parts => startTurn(threadId, parts, model))
        }
      }
      await startTurn(threadId, input, model)
    })
    return true
  }).then(Boolean)
}

async function startTurn(threadId: string, input: UserInput[], connection: string | undefined): Promise<void> {
  const client = gateway()
  const owner = identity()
  const params = { threadId, input, connection }
  if (client.protocolSha256 === PROTOCOL_SHA256) {
    const clientRequestId = crypto.randomUUID()
    await submit(client, c => c.call('turn/start', { ...params, clientRequestId }))
  } else await client.call('turn/start', params)
  // The committed turn now carries this choice. Keeping a local override
  // would mask model changes sent by the hub or another device.
  if (identity() === owner) modelSent(threadId, connection)
}

/** Sends a failed turn's messages again as one message of a new turn: their
 * texts, one after another (the one it was sent and any sent into it while
 * it ran), and the files they went with. */
export function retryTurn(threadId: string, messages: ItemRow[]): Promise<boolean> {
  return run((e) => e.thread.send, async () => {
    const model = useNavigation.getState().model
    const owner = identity()
    const files = await Promise.all(messages.flatMap((message) => message.attachments ?? []).map((a) => attachmentFile(threadId, a)))
    if (owner !== identity()) return false
    const text = messages.flatMap((message) => (message.text ? [message.text] : [])).join('\n\n')
    await withMessageInput(text, files, (input) => startTurn(threadId, input, model))
    return true
  }).then(Boolean)
}
