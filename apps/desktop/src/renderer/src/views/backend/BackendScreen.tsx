// Shown until the window is connected and the first sync is done: reading
// the server settings, connecting, no server yet, or a failure and what to
// do about it. The preview uses the same views with local actions.

import { errorMessage } from '@ollupi/client'
import { ChevronRight, Cloud, Globe, Laptop, RotateCw, Server, Sparkles, TriangleAlert, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { create } from 'zustand'
import type { BackendFailure } from '../../../../shared/ipc'
import { useConnection } from '../../gateway/connection'
import { useLocale, useT } from '../../i18n'
import { desktop } from '../../platform/desktop'
import { ProceduralBreakout } from '../common/wolf/ProceduralBreakout'
import { WolfCanvas } from '../common/wolf/WolfCanvas'
import type { WolfState } from '../common/wolf/wolfEngine'
import { Emblem, Horizon } from '../common/wolf/Wolf'
import { ServersDialog } from '../settings/ServersSection'

export const useWelcomePreview = create<{ open: boolean }>()(() => ({ open: false }))
export const openWelcomePreview = () => useWelcomePreview.setState({ open: true })
export const closeWelcomePreview = () => useWelcomePreview.setState({ open: false })

type PreviewMode = 'welcome' | 'connect' | 'connecting' | 'failed' | 'lab'

const LAB_STATES: { id: WolfState; zh: string; en: string }[] = [
  { id: 'sleep', zh: '睡觉', en: 'Sleep' },
  { id: 'stretch', zh: '伸懒腰', en: 'Stretch' },
  { id: 'wake', zh: '起身', en: 'Wake' },
  { id: 'sit', zh: '蹲坐', en: 'Sit' },
  { id: 'think', zh: '思考', en: 'Think' },
  { id: 'trot', zh: '奔跑', en: 'Trot' },
  { id: 'alert', zh: '提醒', en: 'Alert' },
  { id: 'happy', zh: '开心', en: 'Happy' },
  { id: 'turn', zh: '转身', en: 'Spin' },
]

/** Interactive full-window preview of the Dusk glass startup / onboarding
 * states, reachable from Settings -> General at any time. */
export function WelcomePreview({ onClose }: { onClose(): void }) {
  const m = useT()
  const zh = useLocale((s) => s.locale === 'zh-CN')
  const [mode, setMode] = useState<PreviewMode>('welcome')
  const [labPose, setLabPose] = useState<WolfState>('sit')
  const [labYaw, setLabYaw] = useState<number | undefined>(undefined)
  const [labBreakoutKey, setLabBreakoutKey] = useState<number | null>(null)

  const t = m.shell.backend
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])

  const tabs: { id: PreviewMode; label: string }[] = [
    { id: 'welcome', label: zh ? '首次引导' : 'Welcome' },
    { id: 'connect', label: zh ? '连接方式' : 'Connect' },
    { id: 'connecting', label: zh ? '连接中' : 'Connecting' },
    { id: 'failed', label: zh ? '连接失败' : 'Error' },
    { id: 'lab', label: zh ? '小狼互动' : 'Wolf Lab' },
  ]

  const footer = (
    <div className="no-drag z-10 flex shrink-0 flex-col items-center gap-2 pb-4">
      <span className="rounded-lg bg-ink-fg/90 px-2 text-small text-fg-muted">{t.previewHint}</span>
      <div className="flex flex-wrap items-center justify-center gap-1 rounded-2xl bg-ink-fg/90 p-1 ring-1 ring-line">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={mode === tab.id}
            onClick={() => setMode(tab.id)}
            className={
              mode === tab.id
                ? 'no-drag cursor-pointer rounded-xl bg-ink px-3 py-2 text-small font-semibold text-ink-fg transition-colors'
                : 'no-drag cursor-pointer rounded-xl px-3 py-2 text-small font-medium text-fg-muted transition-colors hover:text-fg'
            }
          >
            {tab.label}
          </button>
        ))}
        <span aria-hidden className="mx-0.5 h-4 w-px bg-line" />
        <button
          type="button"
          onClick={() => void desktop.playBreakout()}
          className="no-drag flex cursor-pointer items-center gap-1 rounded-xl px-3 py-2 text-small font-medium text-focus transition-colors hover:bg-hover hover:text-fg"
        >
          <Sparkles size={12} aria-hidden />
          {zh ? '破框入场' : 'Breakout'}
        </button>
      </div>
    </div>
  )

  return (
    <dialog ref={dialog} aria-label={t.preview} onCancel={onClose}
      onKeyDown={(event) => event.stopPropagation()}
      className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none border-0 p-0">
      <Shell footer={footer}>
        <button type="button" aria-label={m.common.close} onClick={onClose}
          className="no-drag absolute top-4 right-4 z-10 grid size-8 place-items-center rounded-full bg-surface text-fg-muted hover:bg-hover hover:text-fg">
          <X size={16} aria-hidden />
        </button>
        {mode === 'welcome' && <Welcome onStart={() => setMode('connecting')} onChoose={() => setMode('connect')} />}
        {mode === 'connect' && (
          <div className="flex flex-col items-center gap-4">
            <Emblem className="size-14" />
            <h1 className="text-display">{t.options}</h1>
            <div className="flex w-full flex-col gap-2">
              <Option icon={<Laptop size={18} />} title={t.startHere} subtitle={t.localHint} onClick={() => setMode('connecting')} />
              <Option icon={<Server size={18} />} title={t.remote} subtitle={t.remoteHint} onClick={() => setMode('connecting')} />
              <Option icon={<Cloud size={18} />} title="Cloudflare Tunnel" subtitle={t.tunnelHint} onClick={() => setMode('connecting')} />
            </div>
            <button type="button" onClick={() => setMode('welcome')} className="text-small text-fg-muted hover:text-fg">
              {zh ? '返回' : 'Back'}
            </button>
          </div>
        )}
        {mode === 'connecting' && <Waiting label={t.connecting} onChoose={() => setMode('connect')} />}
        {mode === 'lab' && (
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="flex size-56 items-center justify-center rounded-3xl bg-surface ring-1 ring-line">
              {labBreakoutKey !== null ? (
                <ProceduralBreakout
                  key={labBreakoutKey}
                  size={220}
                  onComplete={() => {
                    // Leave the final Dusk Wolf emblem on screen briefly so user can inspect it
                    setTimeout(() => setLabBreakoutKey((cur) => (cur === labBreakoutKey ? null : cur)), 1400)
                  }}
                />
              ) : (
                <WolfCanvas pose={labPose} yawDeg={labYaw} size={220} trackCursor interactive />
              )}
            </div>
            <div className="flex flex-col gap-1">
              <h1 className="text-title font-semibold text-fg">{zh ? '3D SDF 实时小狼' : 'Live 3D SDF Wolf'}</h1>
              <p className="text-small text-fg-muted">{zh ? '纯代码实时渲染 · 零视频资源 · 可 360° 转身' : 'Pure code · Zero video assets · 360° turn'}</p>
            </div>
            <button
              type="button"
              onClick={() => setLabBreakoutKey(Date.now())}
              className="no-drag cursor-pointer rounded-full bg-focus px-4 py-1.5 text-small font-semibold text-ink-fg transition-opacity hover:opacity-90"
            >
              {zh ? (labBreakoutKey !== null ? '↻ 重播 3D 破框入场' : '▶ 播放 3D 破框入场') : (labBreakoutKey !== null ? '↻ Replay 3D breakout' : '▶ Play 3D breakout')}
            </button>
            <div className="flex w-full max-w-[260px] items-center gap-2 text-small text-fg-muted">
              <span className="shrink-0 tabular-nums">{labYaw ?? 0}°</span>
              <input
                type="range"
                aria-label={zh ? '小狼转向角度' : 'Wolf rotation'}
                min={0}
                max={360}
                value={labYaw ?? 0}
                onChange={(e) => setLabYaw(Number(e.target.value))}
                className="no-drag h-1.5 flex-1 cursor-pointer accent-focus"
              />
              {labYaw !== undefined && (
                <button
                  type="button"
                  onClick={() => setLabYaw(undefined)}
                  className="no-drag cursor-pointer text-focus hover:underline"
                >
                  {zh ? '重置' : 'Auto'}
                </button>
              )}
            </div>
            <div className="flex flex-wrap justify-center gap-1.5">
              {LAB_STATES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setLabPose(s.id)
                    if (s.id === 'turn') setLabYaw(undefined)
                  }}
                  className={
                    labPose === s.id
                      ? 'no-drag cursor-pointer rounded-full bg-ink px-3 py-1 text-small font-semibold text-ink-fg'
                      : 'no-drag cursor-pointer rounded-full bg-surface px-3 py-1 text-small font-medium text-fg-muted transition-colors hover:bg-hover hover:text-fg'
                  }
                >
                  {zh ? s.zh : s.en}
                </button>
              ))}
            </div>
          </div>
        )}
        {mode === 'failed' && (
          <Failure failure={{ kind: 'remote', refused: 'host', url: 'wss://gateway.example.com/' }}
            onRetry={() => setMode('connecting')} onChoose={() => setMode('connect')} />
        )}
      </Shell>
    </dialog>
  )
}

export function BackendScreen() {
  const backend = useConnection((s) => s.backend)
  const gateway = useConnection((s) => s.gateway)
  const synced = useConnection((s) => s.synced)
  const lastError = useConnection((s) => s.lastError)
  const m = useT().shell.backend
  const [choosing, setChoosing] = useState(false)
  const choose = () => setChoosing(true)
  const label = backend.status === 'starting' ? m.starting : backend.status === 'stopped' ? m.stopped
    : gateway === 'reconnecting' ? m.reconnecting : gateway === 'connected' && synced ? m.ready : m.connecting

  return (
    <Shell>
      {backend.status === 'failed' ? (
        <Failure failure={backend.failure} onRetry={() => desktop.backend.restart()} onChoose={choose} />
      ) : backend.status === 'unset' ? (
        <Welcome onStart={() => desktop.local.start()} onChoose={choose} />
      ) : (
        <Waiting label={label} waiting={backend.status !== 'stopped' && !(gateway === 'connected' && synced)}
          host={backend.status === 'ready' ? serverHost(backend.url) : undefined}
          error={backend.status === 'ready' && gateway === 'reconnecting' ? lastError : undefined}
          onChoose={backend.status === 'starting' ? undefined : choose} />
      )}
      {choosing && <ServersDialog onClose={() => setChoosing(false)} />}
    </Shell>
  )
}

// Show only the host and port, never the URL credentials, query or path.
function serverHost(url: string) {
  try {
    return new URL(url).host
  } catch {
    return undefined
  }
}

function Shell({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <div className={`dusk-stage ${footer ? 'no-drag' : 'drag'} flex h-full flex-col items-center gap-4 px-6 text-fg`}>
      <div className={`z-1 flex min-h-0 w-full flex-1 items-center justify-center pt-4 ${footer ? '' : 'pb-4'}`}>
        <div className="dusk-card no-drag max-h-full w-full max-w-[432px] overflow-y-auto p-6 wrap-anywhere">
          {children}
        </div>
      </div>
      <Horizon force className="pointer-events-none fixed inset-x-0 bottom-0 mx-auto h-auto w-[min(78vw,620px)] opacity-30" />
      {footer}
    </div>
  )
}

function HeroEmblem({ orbit, alert }: { orbit?: boolean; alert?: boolean }) {
  return (
    <div className="relative grid size-20 place-items-center">
      <div aria-hidden className="dusk-halo pointer-events-none absolute -inset-6 rounded-full" />
      {orbit && <div aria-hidden className="dusk-orbit pointer-events-none absolute -inset-1" />}
      <Emblem className="relative size-18" animate />
      {alert && (
        <span className="absolute right-0 bottom-0 grid size-6 place-items-center rounded-full bg-danger-soft text-danger ring-2 ring-ink-fg">
          <TriangleAlert size={14} aria-hidden />
        </span>
      )}
    </div>
  )
}

function Option({ icon, title, subtitle, onClick, primary, disabled }: {
  icon: ReactNode; title: string; subtitle: string; onClick(): void; primary?: boolean; disabled?: boolean
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className={`${primary ? 'dusk-cta' : 'dusk-ghost-btn'} flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left disabled:opacity-60`}>
      <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-xl ${primary ? 'bg-ink-fg/10' : 'bg-surface'}`}>{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-ui font-semibold">{title}</span>
        <span className="text-small opacity-80">{subtitle}</span>
      </span>
      <ChevronRight aria-hidden size={16} className="shrink-0 opacity-70" />
    </button>
  )
}

type StartupAction = () => void | Promise<void>

function useStartupAction(action: StartupAction) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  async function run() {
    setBusy(true)
    setError(undefined)
    try {
      await action()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run }
}

function Welcome({ onStart, onChoose }: { onStart: StartupAction; onChoose(): void }) {
  const t = useT().shell.backend
  const { busy, error, run } = useStartupAction(onStart)
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <HeroEmblem />
      <div className="flex flex-col gap-1">
        <h1 className="text-display">{t.unset}</h1>
        <p className="text-ui text-fg-muted">{t.unsetHint}</p>
      </div>
      <div className="flex w-full flex-col gap-2 pt-1">
        <Option primary icon={<Laptop size={18} />} title={busy ? t.startLocal : t.startHere}
          subtitle={t.localHint} disabled={busy} onClick={run} />
        {error && <p role="alert" className="selectable text-left text-small text-danger">{error}</p>}
        <Option icon={<Server size={18} />} title={t.connectionSettings} subtitle={t.remoteHint} disabled={busy} onClick={onChoose} />
      </div>
    </div>
  )
}

function Waiting({ label, host, error, waiting = true, onChoose }: {
  label: string; host?: string; error?: string; waiting?: boolean; onChoose?: () => void
}) {
  return (
    <div className="flex flex-col items-center gap-5 text-center">
      <HeroEmblem orbit={waiting} />
      <div role="status" className="flex w-full flex-col items-center gap-1">
        <h1 className="text-display">{label}</h1>
        {host && <span className="selectable font-mono text-small text-fg-muted">{host}</span>}
        {error && <p className="selectable mt-1 max-h-24 overflow-auto text-small text-danger">{error}</p>}
      </div>
      {waiting && <div className="opal-track h-1.5 w-full max-w-56" aria-hidden><div className="opal-indeterminate" /></div>}
      {onChoose && <ChooseServer onClick={onChoose} />}
    </div>
  )
}

function Failure({ failure, onRetry, onChoose }: { failure: BackendFailure; onRetry: StartupAction; onChoose(): void }) {
  const m = useT()
  const t = m.shell.backend
  const { busy, run, error } = useStartupAction(onRetry)
  const remote = failure.kind === 'remote'
  const reason = remote ? t.failure[failure.refused] : undefined
  const editFirst = remote && failure.refused !== 'host'
  const choose = <ChooseServer primary={editFirst} onClick={onChoose} disabled={busy} />
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <HeroEmblem alert />
      <div role="alert" className="flex w-full flex-col gap-2">
        <h1 className="text-display">{reason?.title ?? t.failed}</h1>
        {remote && (
          <div className="selectable flex items-baseline justify-center gap-2 font-mono text-small">
            <span className="shrink-0 text-danger">HTTP {failure.refused === 'token' ? 401 : 403}</span>
            <span className="text-fg-muted">{serverHost(failure.url)}</span>
          </div>
        )}
        <p className="selectable rounded-xl bg-surface px-4 py-3 text-left text-ui text-fg">
          {remote ? reason?.hint : failure.message || t.failure.reported}
        </p>
        {error && <p className="selectable text-small text-danger">{error}</p>}
      </div>
      <div className="flex w-full flex-col gap-2">
        {editFirst && choose}
        <button type="button" disabled={busy} onClick={run}
          className={`${editFirst ? 'dusk-ghost-btn' : 'dusk-cta'} flex h-10 items-center justify-center gap-2 rounded-xl text-ui font-semibold`}>
          <RotateCw size={16} aria-hidden className={busy ? 'motion-safe:animate-spin' : undefined} />
          {remote ? t.retry : m.common.restartBackend}
        </button>
        {!editFirst && choose}
      </div>
    </div>
  )
}

function ChooseServer({ onClick, primary, disabled }: { onClick(): void; primary?: boolean; disabled?: boolean }) {
  const t = useT().shell.backend
  return (
    <button type="button" disabled={disabled} onClick={onClick}
      className={`${primary ? 'dusk-cta' : 'dusk-ghost-btn'} flex h-10 w-full items-center justify-center gap-2 rounded-xl text-ui font-semibold`}>
      <Globe size={16} aria-hidden />{t.connectionSettings}
    </button>
  )
}
