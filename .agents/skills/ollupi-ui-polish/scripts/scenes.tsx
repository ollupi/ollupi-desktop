// Loaded in memory in place of the renderer's preview.tsx. No gateway or real data.
import { createRoot } from 'react-dom/client'
import './src/styles.css'
import { startLocale } from './src/i18n/locale'
import { ToolViewLookup } from './src/views/conversation/tools/registry'
import { viewOf } from './src/views/conversation/tools'
import { ApprovalCard } from './src/views/requests/ApprovalCard'
import { TimelineView } from './src/views/conversation/TimelineView'
import { ThreadGroup } from './src/views/sidebar/ThreadGroup'
import { useNavigation } from './src/domains/navigation'
import { useWorkspaces } from './src/domains/workspaces'
import { useOutcomes } from './src/domains/threadOutcomes'
startLocale()
document.documentElement.dataset.theme = 'dusk'
const at = (n: number) => new Date(Date.now() - n * 60000).toISOString()
const workspace = {
  id: 'w',
  kind: 'project',
  name: '客户交付',
  rootPath: '/Users/ollupi/Documents/客户交付',
  createdAt: at(400),
}
useWorkspaces.setState({ list: [workspace] })
useNavigation.setState({ screen: { kind: 'thread', threadId: 't2' } })
const threads = [
  '核对周五的发布清单',
  '确认试用名单和访谈时间',
  '汇总移动端验收结果',
  '整理这周的客户反馈',
  '检查安装包签名',
  '跟进合同中的交付条款和验收时间',
].map((title, i) => ({
  id: 't' + i,
  title,
  workspaceId: 'w',
  updatedAt: at(i * 7 + 2),
  status: ['waitingOnApproval', 'waitingOnUserInput', 'idle', 'active', 'idle', 'idle'][i],
  ...(i === 4 ? { repliedAt: at(30) } : {}),
}))
useOutcomes.setState({ t4: { at: at(30), failed: true } })
const path = workspace.rootPath + '/2026年第四季度/移动端验收/发布计划/发布前检查清单.md'
const params = {
  approvalId: 'a',
  threadId: 't2',
  itemId: 'i',
  turnId: 't',
  tool: 'write_file',
  arguments: {},
  server: '',
  availableDecisions: ['accept', 'decline', 'acceptForSession'],
  preparedExecution: {
    cwd: workspace.rootPath,
    files: [{ path, after: '核对安装步骤', diff: '+核对安装步骤', added: 1, removed: 0 }],
  },
}
const mode = new URLSearchParams(location.search).get('check')
if (mode === 'long') params.preparedExecution.files[0].path = 'notes/' + 'a'.repeat(170) + '.txt'
if (mode === 'access')
  Object.assign(params, {
    tool: 'run_command',
    escalated: true,
    preparedExecution: { cwd: '/work', escalated: true, program: 'ls', args: ['-la'] },
  })
const request = { kind: 'approval', params, respond: (value: string) => (document.body.dataset.decision = value) }
const turn = {
  id: 't',
  threadId: 't2',
  status: 'completed',
  queuedAt: at(17),
  completedAt: at(15),
  usage: { inputTokens: 1456, outputTokens: 220 },
  model: { connection: 'deepseek-flash' },
}
const items = [
  { type: 'userMessage', text: '整理移动端验收结果，周五能按计划交付吗？' },
  ...[
    '验收记录/移动端验收报告.md',
    '发布计划/发布前检查清单.md',
    '发布计划/客户回复草稿.md',
    '发布计划/回归测试记录.md',
  ].map((path) => ({
    type: 'toolCall',
    responseId: 'r1',
    tool: 'write_file',
    preparedExecution: { cwd: workspace.rootPath, files: [{ path, after: '', diff: '', added: 2, removed: 0 }] },
  })),
  {
    type: 'agentMessage',
    responseId: 'r2',
    text: '**周五可以交付，但还差一次真机复测。**\n\n已通过 18 项检查。离线重连和视频预览需要在周四下午复测，结果已写进验收报告。',
  },
].map((row, i) => ({
  ...row,
  id: 'i' + i,
  turnId: 't',
  seq: i + 1,
  status: 'completed',
  startedAt: at(17),
  completedAt: at(15),
}))
if (mode === 'live') turn.status = 'inProgress'
const activity = mode === 'live' ? { symbol: 'read', label: '读取移动端验收报告.md' } : undefined
const timeline = { thread: threads[2], turns: [turn], items: mode === 'no-answer' || activity ? items.slice(0, -1) : items }
createRoot(document.getElementById('root')!).render(
  <ToolViewLookup.Provider value={viewOf}>
    <div style={{ overflow: 'auto', height: '100%' }}>
      <div id="approval" style={{ width: 'calc(100vw - 290px)', containerType: 'inline-size' }}>
        <div className="mx-auto w-full max-w-thread px-6 py-6">
          <ApprovalCard request={request} />
        </div>
      </div>
      <div id="timeline" style={{ width: 'calc(100vw - 290px)', containerType: 'inline-size' }}>
        <TimelineView activity={activity} timeline={timeline} workspace={workspace} />
      </div>
      <div id="sidebar" className="w-70 bg-ground p-2.5">
        <ThreadGroup threads={threads} workspace={workspace} />
      </div>
    </div>
  </ToolViewLookup.Provider>,
)
