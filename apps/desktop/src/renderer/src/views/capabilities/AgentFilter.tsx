import { Select } from '@ollupi/ui'
import { Users } from 'lucide-react'
import { agentsOf, skillAgents, type SkillAgent } from '../../../../shared/ipc'
import { useT } from '../../i18n'

export type Audience = 'all' | SkillAgent

/** Filtering only affects the list. Edits still refer to the shared item. */
export function forAgent<T extends { roles: string[] }>(items: T[], agent: Audience): T[] {
  return agent === 'all' ? items : items.filter((item) => agentsOf(item.roles).includes(agent))
}

export function AgentFilter({ value, onChange }: { value: Audience; onChange(agent: Audience): void }) {
  const m = useT()
  return (
    <label className="flex min-w-0 items-center gap-2 text-fg-muted">
      <Users size={15} className="shrink-0" aria-hidden />
      <Select aria-label={m.capabilities.filter} className="w-auto min-w-0 text-fg" value={value} onChange={(e) => onChange(e.target.value as Audience)}>
        <option value="all">{m.capabilities.all}</option>
        {skillAgents.map((id) => <option key={id} value={id}>{m.skills.agents[id].name}</option>)}
      </Select>
    </label>
  )
}

export function AgentNames({ roles }: { roles: string[] }) {
  const t = useT().skills
  const agents = agentsOf(roles)
  if (!agents.length) return null
  return <span className="text-small wrap-anywhere text-fg-subtle">{t.skill.agents(agents.map((a) => t.agents[a].name))}</span>
}
