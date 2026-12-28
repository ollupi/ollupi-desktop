// The person's own shell in the workspace's folder, beside the conversation,
// run where the workspace is, which may be another machine than the
// window's: ollupi starts it there and streams it here. One per workspace:
// threads of a workspace share it, and it keeps running while the panel is
// closed, or the window, showing what it printed meanwhile when it opens
// again. It is the person's, not the agent's: it runs with full access and
// asks nothing.

import type { WorkspaceRow } from '@ollupi/protocol'
import { Button, cn, IconButton } from '@ollupi/ui'
import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'
import { Folder, RotateCcw, ShieldAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useAppearance } from '../../domains/appearance'
import { useEnvironment } from '../../domains/environments'
import { attachTerminal, type TerminalStatus } from '../../domains/terminal'
import { useConnection } from '../../gateway/connection'
import { useT } from '../../i18n'
import { SidePanel } from './SidePanel'

export function TerminalPanel({ workspace }: { workspace: WorkspaceRow }) {
  const t = useT().conversation.terminal
  const host = useRef<HTMLDivElement>(null)
  // Reattach after a failed connection, an exit or a confirmed restart.
  const [restarts, setRestarts] = useState(0)
  const [status, setStatus] = useState<TerminalStatus>('connecting')
  const [closing, setClosing] = useState(false)
  const environment = useEnvironment(workspace.environmentId)
  const machine = environment?.name || workspace.environmentId
  const scope = [workspace.name, machine].filter(Boolean).join(' · ')
  const online = useConnection(s => s.gateway === 'connected')
  const ready = status === 'connected'
  const retry = status === 'failed' || status === 'exited'
  const recolor = useRef<() => void>(undefined)
  const appearance = useAppearance()
  useEffect(() => recolor.current?.(), [appearance])
  const { id: workspaceId, environmentId } = workspace
  const stream = useRef<ReturnType<typeof attachTerminal>>(undefined)

  useEffect(() => {
    const el = host.current
    if (!el) return
    const dark = matchMedia('(prefers-color-scheme: dark)')
    const theme = () => {
      const css = getComputedStyle(document.documentElement)
      const color = (name: string) => css.getPropertyValue(name).trim()
      return {
        background: color('--color-canvas'),
        foreground: color('--color-fg'),
        cursor: color('--color-fg'),
        // As the page's ::selection (styles.css), ink at 22%. xterm reads
        // hex and rgb() only: given color-mix() it drew the selection in
        // white, unseen on paper.
        selectionBackground: `${hex(color('--color-ink'))}38`,
        ...(dark.matches ? ansiDark : ansiLight),
      }
    }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const term = new Terminal({
      fontFamily: getComputedStyle(document.documentElement).getPropertyValue('--font-mono').trim(),
      fontSize: 12,
      cursorBlink: !reduced.matches,
      disableStdin: true,
      cursorInactiveStyle: 'none',
      lineHeight: 1.25,
      scrollback: 5000,
      // A program that takes the mouse (vim, less, an agent's TUI) gets every
      // drag, so nothing could be selected to copy; Option-drag selects all
      // the same, as in Terminal and iTerm.
      macOptionClickForcesSelection: true,
      theme: theme(),
    })
    // The page's colours follow the system as it changes; the terminal's
    // were read once, so they are read again.
    const updateTheme = () => { term.options.theme = theme() }
    const updateMotion = () => { term.options.cursorBlink = !reduced.matches }
    recolor.current = updateTheme
    dark.addEventListener('change', updateTheme)
    reduced.addEventListener('change', updateMotion)
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(el)
    fit.fit()
    const session = attachTerminal(workspaceId, environmentId, {
      size: () => ({ cols: term.cols, rows: term.rows }),
      reset: () => term.reset(),
      write: data => term.write(data),
      status: (state) => {
        term.options.disableStdin = state !== 'connected'
        if (state === 'exited' || state === 'failed') term.blur()
        setStatus(state)
      },
    })
    stream.current = session
    const input = term.onData(session.send)
    const resized = term.onResize(session.resize)
    const observer = new ResizeObserver(() => fit.fit())
    observer.observe(el)
    term.focus()
    return () => {
      stream.current = undefined
      session.dispose()
      recolor.current = undefined
      dark.removeEventListener('change', updateTheme)
      reduced.removeEventListener('change', updateMotion)
      observer.disconnect()
      input.dispose()
      resized.dispose()
      term.dispose()
    }
  }, [workspaceId, environmentId, restarts])

  const restart = async () => {
    const current = stream.current
    if (!current || closing || !confirm(t.confirmRestart(scope))) return
    setClosing(true)
    const closed = await current.close()
    if (closed && stream.current === current) setRestarts(n => n + 1)
    setClosing(false)
  }

  return (
    <SidePanel
      panel="terminal"
      width="half"
      title={t.title}
      closeLabel={t.close}
      bare
      actions={ready && (
        <IconButton label={t.restart} size="sm" disabled={closing || !online} onClick={() => void restart()}>
          <RotateCcw size={14} />
        </IconButton>
      )}
      chrome={
        <div className="flex items-center gap-2 border-b border-line px-5 pb-3 text-ui text-fg-muted" title={scope}>
          <Folder size={16} aria-hidden className="shrink-0" />
          <span className="truncate text-fg">{workspace.name}</span>
          {machine && <span className="max-w-1/2 shrink-0 truncate">· {machine}</span>}
        </div>
      }
    >
      {/* FitAddon measures the full host box. Keep gutters outside its grid. */}
      <div ref={host} className="my-3 mr-1 ml-5 min-h-0 flex-1 overflow-hidden bg-canvas" />
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-2 text-small">
        <span role="status" className={cn('flex items-center gap-2', status === 'failed' ? 'text-danger' : 'text-fg-muted')}>
          <span aria-hidden className={cn('size-1.5 rounded-full', ready ? 'bg-success' : 'bg-current')} />
          {t[status]}
        </span>
        {retry ? (
          <Button size="sm" disabled={!online} className="h-7" onClick={() => setRestarts(n => n + 1)}>
            {status === 'exited' ? t.start : t.retry}
          </Button>
        ) : (
          <span className="flex items-center gap-1 text-fg-muted">
            <ShieldAlert size={14} aria-hidden />
            {t.access}
          </span>
        )}
      </div>
    </SidePanel>
  )
}

/** An opaque CSS colour as #rrggbb, the form a canvas gives it back in. */
function hex(css: string): string {
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return css
  ctx.fillStyle = css
  return ctx.fillStyle
}

// The 16 colours a shell prints in, one set per scheme: xterm's own are made
// for a dark ground and wash out on paper. Each reads at 4.5:1 or more on its
// scheme's canvas (#f8f7f4, #1d201f); red is the danger hue, so a prompt in
// red still reads as the shell's colour, not as ochre's "needs you".
const ansiLight = {
  black: '#22252a',
  red: '#a3264a',
  green: '#35652d',
  yellow: '#755600',
  blue: '#2c5a87',
  magenta: '#7a3f86',
  cyan: '#1f6668',
  white: '#4c5057',
  brightBlack: '#5b5f66',
  brightRed: '#a3264a',
  brightGreen: '#35652d',
  brightYellow: '#755600',
  brightBlue: '#2c5a87',
  brightMagenta: '#7a3f86',
  brightCyan: '#1f6668',
  brightWhite: '#22252a',
}
const ansiDark = {
  black: '#5b605c',
  red: '#f08aa6',
  green: '#9fcf8f',
  yellow: '#e3c27a',
  blue: '#8fb4e0',
  magenta: '#d3a2e0',
  cyan: '#7fcfcf',
  white: '#d5d8d2',
  brightBlack: '#8e948c',
  brightRed: '#f5a3b9',
  brightGreen: '#b5dca8',
  brightYellow: '#ecd197',
  brightBlue: '#a9c5e8',
  brightMagenta: '#ddb6e8',
  brightCyan: '#9cdada',
  brightWhite: '#ecedea',
}
