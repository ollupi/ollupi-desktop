import { Button, Tabs } from '@ollupi/ui'
import { BookOpen, Cable, Wrench } from 'lucide-react'
import { useState } from 'react'
import { useToolCatalog } from '../../domains/mcp'
import { go, type CapabilityTab } from '../../domains/navigation'
import { useConnection } from '../../gateway/connection'
import { useT } from '../../i18n'
import { NavPage } from '../common/NavPage'
import { AgentFilter, type Audience } from './AgentFilter'
import { McpSection } from './McpSection'
import { SkillsSection } from './SkillsSection'
import { ToolsSection } from './ToolsSection'

const tabs = [
  { id: 'skills', Icon: BookOpen },
  { id: 'mcp', Icon: Cable },
  { id: 'tools', Icon: Wrench },
] as const

function CapabilityTabs({ tab, onChange, inline }: { tab: CapabilityTab; onChange(tab: CapabilityTab): void; inline?: boolean }) {
  const t = useT().capabilities
  const items = tabs.map(({ id, Icon }) => ({ id, label: t.tabs[id].label, icon: <Icon size={15} aria-hidden /> }))
  return <Tabs label={t.title} orientation={inline ? 'horizontal' : 'auto'} tabs={items} value={tab} onChange={onChange} />
}

export function CapabilitiesScreen({ tab }: { tab: CapabilityTab }) {
  const t = useT().capabilities
  const [agent, setAgent] = useState<Audience>('all')
  return (
    <NavPage
      title={t.title}
      actions={<AgentFilter value={agent} onChange={setAgent} />}
      nav={<CapabilityTabs tab={tab} onChange={(id) => go({ kind: 'capabilities', tab: id })} />}
      panel={{ role: 'tabpanel', id: `panel-${tab}`, 'aria-labelledby': `tab-${tab}` }}
    >
      <CapabilityBody tab={tab} agent={agent} />
    </NavPage>
  )
}

export function CapabilitiesSection() {
  const [tab, setTab] = useState<CapabilityTab>('skills')
  const [agent, setAgent] = useState<Audience>('all')
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="overflow-x-auto">
          <CapabilityTabs tab={tab} onChange={setTab} inline />
        </div>
        <AgentFilter value={agent} onChange={setAgent} />
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="flex flex-col gap-3">
        <CapabilityBody tab={tab} agent={agent} />
      </div>
    </div>
  )
}

function CapabilityBody({ tab, agent }: { tab: CapabilityTab; agent: Audience }) {
  const m = useT()
  const connected = useConnection((s) => s.gateway === 'connected')
  return (
    <>
      <p className="text-ui text-fg-muted">{m.capabilities.tabs[tab].description}</p>
      {!connected && <p role="status" className="text-small text-fg-muted">{m.shell.connection.reconnecting}</p>}
      {tab === 'skills' ? <SkillsSection agent={agent} online={connected} /> : <CatalogTab tab={tab} agent={agent} />}
    </>
  )
}

function CatalogTab({ tab, agent }: { tab: 'mcp' | 'tools'; agent: Audience }) {
  const { catalog, refresh } = useToolCatalog()
  const connected = useConnection((s) => s.gateway === 'connected')
  const t = useT()
  if (!connected) return null
  if (!catalog) return <Button variant="ghost" onClick={refresh}>{t.settings.mcp.refreshStatus}</Button>
  return tab === 'mcp' ? <McpSection {...catalog} agent={agent} refresh={refresh} /> : <ToolsSection {...catalog} agent={agent} />
}
