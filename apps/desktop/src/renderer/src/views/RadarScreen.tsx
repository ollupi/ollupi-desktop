import { AutoTextarea, Button } from '@ollupi/ui'
import { Radar } from 'lucide-react'
import { openThread } from '../domains/conversation'
import { go } from '../domains/navigation'
import { useRadarController } from '../domains/radarController'

export function RadarScreen() {
  const { zh, pick, focus, setFocus, savedFocus, busy, running, radarWorkspace, scanThreads, projects, model, dirty, submit, createWorkspace } = useRadarController()
  return (
    <div className="flex h-full flex-col">
      <header className="drag flex h-16 shrink-0 items-center gap-3 px-6">
        <Radar size={20} aria-hidden />
        <h1 className="text-title">Radar</h1>
        {model && (
          <span className="text-small text-fg-muted">
            {model.connection} {model.images ? pick('· 图文', '· Vision') : pick('· 纯文本', '· Text only')}
          </span>
        )}
        <div className="no-drag ml-auto">
          {running ? (
            <Button size="sm" className="rounded-full" onClick={() => void openThread(running)}>{pick('查看本轮浏览', 'View current scan')}</Button>
          ) : (
            <Button size="sm" variant="primary" className="rounded-full" disabled={!model || busy || !focus.trim() || !projects.length} loading={busy} onClick={() => submit(true)}>
              {dirty ? pick('保存并浏览', 'Save and scan') : pick('浏览一轮', 'Scan once')}
            </Button>
          )}
        </div>
      </header>
      <div className="scroll-centered min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-3xl flex-col gap-3.5 px-6 pb-10 pt-2">
          <section className="flex flex-col gap-2.5 rounded-3xl bg-surface px-5 py-4">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="focus" className="text-ui font-semibold text-fg">
                {pick('在 X 上关注什么？', 'What should Radar look for on X?')}
              </label>
              <Button size="sm" className="bg-canvas hover:bg-raised" disabled={busy || !dirty || !focus.trim()} onClick={() => submit(false)}>
                {pick('保存说明', 'Save focus')}
              </Button>
            </div>
            <AutoTextarea
              id="focus"
              rows={2}
              maxRows={8}
              disabled={savedFocus === undefined || busy}
              maxLength={20000}
              value={focus}
              onChange={(e) => setFocus(e.target.value)}
              className="rounded-2xl bg-canvas px-3.5 py-2.5 text-ui leading-relaxed"
              placeholder={pick(
                '例如，把 Agent 开发岗位交给 me，把有实测数据的推理优化交给 ollupi-model。跳过营销和重复转载。',
                'For example, send engineering jobs to me and inference benchmarks to ollupi-model. Skip ads and reposts.',
              )}
            />
            <p className="text-small text-fg-muted">
              {pick(
                'Radar 只读浏览 X 首页，按关注说明筛选新推文。每条有价值的推文会在最匹配的项目中新建一个研究对话。',
                'Radar reads your X timeline and starts a research conversation in the best matching project for each worthwhile new post.',
              )}
            </p>
            {!model && (
              <button className="text-left text-small text-danger underline" onClick={() => go({ kind: 'settings', tab: 'models' })}>
                {pick('请先在模型设置中添加可用模型', 'Add a model connection in Models first')}
              </button>
            )}
            {!projects.length && <p className="text-small text-fg-muted">{pick('请先添加一个项目来接收推文。', 'Add a project to receive posts first.')}</p>}
          </section>
          <section className="flex flex-col gap-3 rounded-3xl bg-surface px-5 py-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-ui font-semibold text-fg">{pick('Radar 专用工作区', 'Dedicated Radar workspace')}</h2>
                <p className="text-small text-fg-muted">
                  {radarWorkspace
                    ? pick('扫描对话与定时任务统一保存在这个独立工作区，不污染默认工作空间。', 'Scans and scheduled runs live in this isolated workspace instead of your default scratch space.')
                    : pick('首次浏览或点击右侧按钮会自动创建名为 Radar 的独立工作区。', 'A dedicated Radar workspace is created automatically on first scan or via the button.')}
                </p>
              </div>
              {radarWorkspace ? (
                <Button size="sm" className="rounded-full bg-canvas hover:bg-raised" onClick={() => go({ kind: 'draft', workspaceId: radarWorkspace.id })}>
                  {pick('打开工作区', 'Open workspace')}
                </Button>
              ) : (
                <Button
                  size="sm"
                  className="rounded-full bg-canvas hover:bg-raised"
                  disabled={busy}
                  onClick={() => void createWorkspace()}
                >
                  {pick('创建工作区', 'Create workspace')}
                </Button>
              )}
            </div>
            {scanThreads.length > 0 && (
              <ul className="flex flex-col gap-1.5 rounded-2xl bg-canvas p-1.5">
                {scanThreads.map((thread) => (
                  <li key={thread.id}>
                    <button
                      type="button"
                      onClick={() => void openThread(thread.id)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-ui text-fg transition-colors duration-100 ease-standard hover:bg-hover focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
                    >
                      <span className="truncate">{thread.title || 'Radar · X'}</span>
                      <span className="shrink-0 text-small text-fg-subtle tabular-nums">
                        {new Date(thread.updatedAt).toLocaleDateString(zh ? 'zh-CN' : 'en-US', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
