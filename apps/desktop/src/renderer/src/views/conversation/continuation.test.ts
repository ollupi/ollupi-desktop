import { expect, it } from 'vitest'
import { continuationReason } from './continuation'

const completed = { status: 'completed' } as const
const limit = '[runtime] Tool use has stopped: reached the tool call limit (400).\nDo not call tools.'

it('offers continuation after a missing summary even on a page without the original message', () => {
  const error = 'run: model call: compaction: the model returned neither a tool call nor an answer (finish_reason=stop) (the request carried 45482 tokens)'
  expect(continuationReason({ status: 'failed', error }, [])).toBe('emptySummary')
  expect(continuationReason({ status: 'failed', error: 'connection lost' }, [])).toBe('failed')
  expect(continuationReason({ status: 'interrupted' }, [])).toBe('stopped')
})

it('identifies a call limit even when the final answer completed', () => {
  for (const text of [limit, limit.replace('tool call limit (400)', 'model call limit (200)')]) {
    expect(continuationReason(completed, [{ type: 'notice', text }, { type: 'agentMessage' }])).toBe('limit')
  }
})

it('ignores normal answers, refusals, superseded notices and active turns', () => {
  const notice = { type: 'notice', text: limit } as const
  expect(continuationReason(completed, [])).toBeUndefined()
  expect(continuationReason(completed, [{ type: 'agentMessage', text: limit }])).toBeUndefined()
  expect(continuationReason(completed, [{ type: 'notice', text: '[runtime] Tool use has stopped: the user declined run_command.' }])).toBeUndefined()
  expect(continuationReason(completed, [notice, { type: 'userMessage' }])).toBeUndefined()
  expect(continuationReason({ status: 'inProgress' }, [notice])).toBeUndefined()
  expect(continuationReason({ status: 'queued' }, [])).toBeUndefined()
})
