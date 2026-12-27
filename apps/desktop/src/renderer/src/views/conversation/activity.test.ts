import type { Timeline } from '@ollupi/core'
import type { ItemRow } from '@ollupi/protocol'
import { expect, it } from 'vitest'
import { en, zh } from '../../i18n/messages/conversation'
import { toolActivity, turnStatus, withLiveProcess } from './activity'

const at = '2026-01-01T00:00:00Z'
const item = (fields: Partial<ItemRow>): ItemRow => ({
  id: 'i', turnId: 't', seq: 1, updated: 1, startedAt: at, type: 'toolCall', status: 'inProgress', ...fields,
})
const timeline = (...items: ItemRow[]): Timeline => ({
  seq: 1, hasMore: false, items,
  thread: { id: 'th', workspaceId: 'w', title: '', settings: { permissions: {} }, status: 'active', createdAt: at, updatedAt: at },
  turns: [{
    id: 't', threadId: 'th', status: 'inProgress', queuedAt: at, responses: [],
    agent: 'full-main-agent', model: { name: 'm', connection: 'm' },
    usage: { inputTokens: 0, cachedInputTokens: 0, cacheWriteInputTokens: 0, outputTokens: 0 },
  }],
})
const command = (program: string) => item({
  tool: 'run_command', preparedExecution: { cwd: '/private', program, args: ['python', 'secret'] },
})

it.each([
  ['/bin/bash', 'command', 'bash'],
  ['/usr/bin/python3.13', 'python', 'python3.13'],
  ['C:\\Tools\\python.exe', 'python', 'python.exe'],
  ['node', 'js', 'node'],
  ['git', 'git', 'git'],
  ['rg', 'search', 'rg'],
])('identifies %s without exposing the working directory or arguments', (program, symbol, name) => {
  expect(toolActivity(command(program), zh)).toEqual({ symbol, label: '正在运行 ' + name })
})

it('shows the still-running tool, ignoring later finished calls and other turns', () => {
  const t = timeline(
    item({ tool: 'read_file', arguments: '{"path":"/dir/report.csv"}' }),
    item({ id: 'later', tool: 'web_fetch', status: 'completed' }),
    item({ id: 'other', turnId: 'old', tool: 'web_search' }),
  )
  expect(turnStatus(t, 'active', en)).toEqual({ symbol: 'read', label: 'Reading report.csv' })
  t.items[0]!.status = 'completed'
  expect(turnStatus(t, 'active', zh)).toEqual({ symbol: 'think', label: zh.items.thinking })
  t.items.push(item({ type: 'agentMessage', updated: 0 }))
  expect(turnStatus(t, 'active', en)).toEqual({ symbol: 'reply', label: en.activity.reply })
})

it('gives approvals and questions precedence, and clears the ball on interruption', () => {
  const t = timeline(command('python'))
  expect(turnStatus(t, 'waitingOnApproval', zh)).toEqual({ waiting: true, label: zh.screen.waitingApproval })
  expect(turnStatus(t, 'waitingOnUserInput', en)).toEqual({ waiting: true, label: en.screen.waitingAnswer })
  t.turns[0]!.status = 'interrupted'
  expect(turnStatus(t, 'waitingOnApproval', en)).toBeUndefined()
})

it('distinguishes preparation, background work and its report', () => {
  const t = timeline(item({ tool: 'run_command', status: 'pending' }))
  expect(turnStatus(t, 'active', en)).toEqual({ symbol: 'command', label: en.activity.preparing })
  t.items[0] = item({ tool: 'run_command', taskId: 'task', status: 'completed' })
  expect(turnStatus(t, 'active', en)).toEqual({ symbol: 'agent', label: en.screen.awaiting(0, 1) })
  t.items.push(item({ type: 'agentReport', status: 'completed', launchItemId: 'i' }))
  expect(turnStatus(t, 'active', en)).toEqual({ symbol: 'think', label: en.items.thinking })
})

it('gives the wolf one place before the first tool, during a reply and after steering', () => {
  const message = { kind: 'message', item: item({ type: 'userMessage' }) } as const
  const answer = { kind: 'answer', item: item({ type: 'agentMessage' }) } as const
  const process = { kind: 'process' as const, items: [command('git')] }
  expect(withLiveProcess([message]).parts).toEqual([message, { kind: 'process', items: [] }])
  expect(withLiveProcess([message, answer]).parts).toEqual([message, { kind: 'process', items: [] }, answer])
  const streaming = withLiveProcess([message, process, answer])
  expect(streaming.live).toBe(process)
  expect(streaming.parts).toHaveLength(3)
  const steered = withLiveProcess([message, process, message])
  expect(steered.live).toBe(steered.parts.at(-1))
  expect(steered.live).not.toBe(process)
})
