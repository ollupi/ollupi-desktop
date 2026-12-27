import { cn, TileMenu, useTooltip } from '@ollupi/ui'
import { Download, Ellipsis, FolderTree, Gauge, Globe, ListTodo, SquareTerminal } from 'lucide-react'
import { exportThread } from '../../domains/export'
import { togglePanel, usePanel } from '../../domains/navigation'
import { useT } from '../../i18n'

const ICONS = {
  browser: Globe,
  files: FolderTree,
  terminal: SquareTerminal,
  context: Gauge,
  todos: ListTodo,
}

// Buttons on the canvas; in a narrow header (the window, or a panel beside
// the conversation) only their icons stay, and the tooltip names them.
const panelButton =
  'flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-ui font-semibold transition-colors duration-100 ease-standard focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none'
// On reads like a switch that is on: moss, so the open panel's button is
// found at a glance among its neighbours.
const state = (on: boolean) => (on ? 'bg-ink text-ink-fg hover:opacity-90' : 'text-fg-muted hover:bg-hover hover:text-fg')

/** Keep Browser and the Super Agent's Todos beside the title at every width. */
export function PanelButtons({ workspace, thread, hub = false }: { workspace: boolean; thread: string | undefined; hub?: boolean }) {
  const panel = usePanel()
  const m = useT()
  const t = m.conversation.more
  const menuPanels: (keyof typeof ICONS)[] = []
  if (workspace && !hub) menuPanels.push('files', 'terminal')
  if (thread) menuPanels.push('context')

  const tiles = menuPanels.map((p) => {
    const Icon = ICONS[p]
    return { value: p, label: m.conversation.screen[p], description: t.about[p], icon: <Icon size={14} aria-hidden /> }
  })
  const actions = thread
    ? [
        { label: t.exportMarkdown, icon: <Download size={14} aria-hidden />, onSelect: () => void exportThread(thread, 'markdown') },
        { label: t.exportJson, icon: <Download size={14} aria-hidden />, onSelect: () => void exportThread(thread, 'json') },
      ]
    : []
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {hub && <PanelButton panel="todos" on={panel === 'todos'} />}
      <PanelButton panel="browser" on={panel === 'browser'} />
      {tiles.length > 0 && (
        <TileMenu
          label={t.label}
          value={panel}
          tiles={tiles}
          onPick={togglePanel}
          actions={actions}
          className={cn(panelButton, state(tiles.some((tile) => tile.value === panel)))}
        >
          <Ellipsis size={16} aria-hidden />
        </TileMenu>
      )}
    </div>
  )
}

function PanelButton({ panel, on }: { panel: 'browser' | 'todos'; on: boolean }) {
  const m = useT()
  const Icon = ICONS[panel]
  const name = m.conversation.screen[panel]
  const { trigger, tooltip } = useTooltip({ label: name, hint: m.conversation.more.about[panel] })
  return (
    <>
      <button
        type="button"
        aria-label={name}
        aria-pressed={on}
        onClick={() => togglePanel(panel)}
        className={cn(panelButton, state(on), '@3xl:px-3')}
        {...trigger}
      >
        <Icon size={14} aria-hidden />
        <span className="hidden @3xl:inline">{name}</span>
      </button>
      {tooltip}
    </>
  )
}
