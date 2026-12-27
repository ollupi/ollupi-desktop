import { useEffect, useMemo, useState } from 'react'
import { openThread } from './conversation'
import { defaultEnvironment, useEnvironments } from './environments'
import { useModels } from './models'
import { openPanel, useNavigation } from './navigation'
import { ensureRadarWorkspace, isRadarWorkspace, radarModel, radarProjects, startRadar, useRadar } from './radar'
import { useThreads } from './threads'
import { useWorkspaces } from './workspaces'
import { gateway, identity, useConnection } from '../gateway/connection'
import { run } from '../gateway/run'
import { useLocale } from '../i18n'
import { desktop } from '../platform/desktop'

export function useRadarController() {
  const zh = useLocale((s) => s.locale === 'zh-CN')
  const pick = (cn: string, en: string) => (zh ? cn : en)
  const defaultFocus = pick(
    '关注 AI Agent 基础设施。将匹配 Go 或 Agent Runtime 的招聘岗位交给对应项目，将可复现的本地推理优化交给 ollupi-model，将有一手材料的 Agent 工程案例交给 ollupi。只选择已有项目，跳过营销和重复转述。',
    'Watch AI agent infrastructure. Route Go and runtime jobs to the relevant project, reproducible local inference improvements to ollupi-model, and first-hand engineering reports to ollupi. Use existing projects only. Skip promotions and reposts.',
  )
  const [savedFocus, setSavedFocus] = useState<string>()
  const [focus, setFocus] = useState('')
  const [busy, setBusy] = useState(false)
  const running = useRadar(s => s.threadId)
  const workspaces = useWorkspaces(s => s.list)
  const radarWorkspace = workspaces.find(isRadarWorkspace)
  const threads = useThreads(s => s.list)
  const scanThreads = useMemo(
    () =>
      radarWorkspace
        ? threads.filter(t => t.workspaceId === radarWorkspace.id && !t.archivedAt).slice(0, 12)
        : [],
    [threads, radarWorkspace],
  )
  const environmentId = useEnvironments(s => defaultEnvironment(s.list)?.id)
  const projects = radarProjects(workspaces)
  const model = useModels(s => radarModel(s.list))
  const owner = useConnection(s => s.identity)
  const dirty = focus.trim() !== savedFocus

  useEffect(() => {
    if (!owner) return
    let active = true
    void run(() => 'Radar', async () => {
      const saved = await desktop.radar.focus(owner.key)
      if (!active) return
      setSavedFocus(saved)
      setFocus(saved || defaultFocus)
    })
    return () => { active = false }
  }, [defaultFocus, owner])

  function submit(scan: boolean) {
    if (!owner || busy || !focus.trim()) return
    setBusy(true)
    void run(() => 'Radar', async () => {
      if (dirty) {
        await desktop.radar.saveFocus(owner.key, focus.trim())
        setSavedFocus(focus.trim())
      }
      if (identity() !== owner || !scan || !model || useNavigation.getState().screen.kind !== 'radar') return
      const id = await startRadar(gateway(), focus.trim(), model.connection, () => useWorkspaces.getState().list, zh, environmentId)
      if (owner === identity() && useNavigation.getState().screen.kind === 'radar') {
        void openThread(id)
        openPanel('browser')
      }
    }).finally(() => setBusy(false))
  }

  const createWorkspace = () => run(() => 'Radar', () =>
    ensureRadarWorkspace(gateway(), () => useWorkspaces.getState().list, environmentId, zh))
  return { zh, pick, focus, setFocus, savedFocus, busy, running, radarWorkspace, scanThreads, projects, model, dirty, submit, createWorkspace }
}
