import type { Annotations, ToolDescriptor } from '@ollupi/protocol'
import { Badge, ClampText } from '@ollupi/ui'
import { BookOpen, Brain, CalendarClock, ChevronDown, ChevronRight, ClipboardList, FileText, Folder, Globe, MessageSquare, Monitor, Search, Users, Waypoints, Wrench } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { ToolCatalog } from '../../domains/mcp'
import { useT, type Messages } from '../../i18n'
import { AgentNames, forAgent, type Audience } from './AgentFilter'

/** The providers ollupi and this app register, in the order a person meets
 * what they do; one not listed here keeps its own name, after these. */
const order = ['workspace', 'web', 'browser', 'plan', 'user_input', 'subagents', 'hub', 'memory', 'skills', 'cron', 'context', 'tool_registry', 'deferred_tools']
type Known = keyof Messages['capabilities']['groups']
const icons: Record<Known, typeof Wrench> = {
  workspace: Folder, web: Globe, browser: Monitor, plan: ClipboardList, user_input: MessageSquare,
  subagents: Users, hub: Waypoints, memory: Brain, skills: BookOpen, cron: CalendarClock,
  context: FileText, tool_registry: Search, deferred_tools: Wrench,
}

export function ToolsSection({ tools, servers, agent }: ToolCatalog & { agent: Audience }) {
  const m = useT()
  const groups = useMemo(() => {
    const rank = (p: string) => (order.includes(p) ? order.indexOf(p) : order.length)
    const grouped = new Map<string, ToolDescriptor[]>()
    const external = new Set(servers.map((s) => s.name))
    for (const t of forAgent(tools, agent)) {
      if (external.has(t.provider)) continue
      const group = grouped.get(t.provider)
      if (group) group.push(t)
      else grouped.set(t.provider, [t])
    }
    return [...grouped].sort(([a], [b]) => rank(a) - rank(b))
  }, [tools, servers, agent])
  if (!groups.length) return <p className="text-ui text-fg-muted">{m.capabilities.noTools}</p>
  return (
    <ul className="management-card divide-y divide-line">
      {groups.map(([provider, list]) => <ToolGroup key={provider} provider={provider} list={list} />)}
    </ul>
  )
}

function ToolGroup({ provider, list }: { provider: string; list: ToolDescriptor[] }) {
  const m = useT()
  const [open, setOpen] = useState(false)
  const key = Object.hasOwn(icons, provider) ? provider as Known : undefined
  const group = key && m.capabilities.groups[key]
  const Icon = key ? icons[key] : Wrench
  const Chevron = open ? ChevronDown : ChevronRight
  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-3 rounded-xl px-5 py-3 text-left hover:bg-hover focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
      >
        <Icon size={17} className="shrink-0 text-ink" aria-hidden />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-ui font-semibold wrap-anywhere text-fg">{group?.name ?? provider}</span>
          {group && <span className="text-small text-fg-muted">{group.about}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-2 text-small text-fg-muted tabular-nums">
          {m.capabilities.toolCount(list.length)}
          <Chevron size={14} aria-hidden />
        </span>
      </button>
      {open && (
        <ul className="mx-4 mb-3 flex flex-col gap-4 rounded-lg bg-surface p-4">
          {list.map((t) => (
            <li key={t.name} className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <code className="selectable font-mono text-small wrap-anywhere text-fg">{t.name}</code>
                <Hints annotations={t.annotations} />
              </div>
              {t.description && (
                <ClampText text={t.description} lines={2} more={m.common.showAll} less={m.common.showLess} className="max-w-prose text-small text-fg-muted" />
              )}
              <AgentNames roles={t.roles} />
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

/** What a tool does to the world, in words; neutral, as they describe the
 * tool rather than a state. tools.OpenWorld: a tool reaches outside unless
 * it says it does not. */
function Hints({ annotations: a }: { annotations: Annotations }) {
  const m = useT()
  return (
    <>
      {a.readOnlyHint && <Badge>{m.settings.tools.readOnly}</Badge>}
      {a.destructiveHint && <Badge>{m.settings.tools.destructive}</Badge>}
      {(a.openWorldHint ?? true) && <Badge>{m.settings.tools.external}</Badge>}
    </>
  )
}
