import { Badge, Button, cn, Picker, SectionNav } from '@ollupi/ui'
import { Bell, Blocks, ChartColumn, ChevronDown, Cpu, EyeOff, Languages, Monitor, Palette, Plus, Search, Server, Settings2, Shield, ShieldCheck, UserRound, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { adminSettingsTabs, go, isAdminSettingsTab, personalSettingsTabs, type SettingsTab } from '../../domains/navigation'
import { useCatalog } from '../../domains/catalog'
import { useProfile } from '../../domains/profile'
import { NavPage } from '../common/NavPage'
import { themes } from '../../domains/appearance'
import { noticeKinds } from '../../domains/notifications'
import { updateUserPermissions, useSettings } from '../../domains/settings'
import { useConnection } from '../../gateway/connection'
import { useT } from '../../i18n'
import { CapabilitiesSection } from '../capabilities/CapabilitiesScreen'
import { General, Redaction } from './GeneralSection'
import { ModelsSection, type Editing } from './ModelsSection'
import { PermissionEditor } from './PermissionEditor'
import { Appearance, Language, Notifications } from './PreferenceSections'
import { NewProfileButton, ProfilesSection } from './ProfilesSection'
import { EnvironmentsSection } from './EnvironmentsSection'
import { ServersSection, useServers } from './ServersSection'
import { UsageSection } from './UsageSection'

const sectionIcons: Record<SettingsTab, LucideIcon> = {
  profiles: UserRound, general: Settings2, servers: Server, environments: Monitor, redaction: EyeOff,
  notifications: Bell, appearance: Palette, language: Languages, permissions: ShieldCheck,
  models: Cpu, usage: ChartColumn, capabilities: Blocks,
}

const bodies: Record<Exclude<SettingsTab, 'models' | 'environments' | 'servers' | 'general'>, () => ReactNode> = {
  profiles: ProfilesSection,
  language: Language,
  appearance: Appearance,
  notifications: Notifications,
  permissions: Permissions,
  redaction: Redaction,
  usage: UsageSection,
  capabilities: CapabilitiesSection,
}

// Sections scroll to 20px from the top. Leave a little tolerance for rounding.
const REACHED = 24

/** Every part of the settings on one page, each under its name with a line
 * on what it is for, read by scrolling. The parts are listed on the left:
 * the one in view is marked, and a click leads to one. tab is the part the
 * page was asked to show, as a link to the settings names one. */
export function SettingsScreen({ tab }: { tab: SettingsTab }) {
  const m = useT()
  const t = m.settings.screen
  const operator = useProfile((s) => s.operator)
  const connected = useConnection((s) => s.gateway === 'connected')
  const canAddProvider = useCatalog((s) => s.operator === true && !!s.list?.length)
  const servers = useServers()
  const [addingEnvironment, setAddingEnvironment] = useState(false)
  const [editingModel, setEditingModel] = useState<Editing>()
  const visibleTabs: SettingsTab[] = operator ? [...personalSettingsTabs, ...adminSettingsTabs] : [...personalSettingsTabs]
  const effectiveTab: SettingsTab = !operator && isAdminSettingsTab(tab) ? 'profiles' : tab
  const scroller = useRef<HTMLDivElement>(null)
  const [current, setCurrent] = useState<SettingsTab>(effectiveTab)
  const toSectionItem = (id: SettingsTab) => {
    const Icon = sectionIcons[id]
    return { id, label: t.sections[id].label, icon: <Icon size={16} aria-hidden className="shrink-0" /> }
  }
  const personalSections = personalSettingsTabs.map(toSectionItem)
  const adminSections = operator ? adminSettingsTabs.map(toSectionItem) : []
  // While the page glides to a part, the parts it passes are not marked.
  const gliding = useRef(false)
  const opened = useRef(false)

  const show = useCallback((id: SettingsTab, smooth: boolean) => {
    const el = document.getElementById(sectionId(id))
    if (!el) return
    smooth = smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches
    gliding.current = smooth
    // A glide that has nowhere to go ends without a scrollend.
    if (smooth) setTimeout(() => (gliding.current = false), 1000)
    el.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'instant' })
    setCurrent(id)
  }, [])
  // The part asked for: at once when the page opens, gliding when a click
  // or a link names another while it is open.
  useEffect(() => {
    show(effectiveTab, opened.current)
    opened.current = true
  }, [effectiveTab, show])

  const select = (id: SettingsTab) => {
    if (id === effectiveTab) show(id, true)
    else go({ kind: 'settings', tab: id })
  }

  // The part in view: the last whose top has passed the top of the page, or
  // the last part once the page is scrolled to its end.
  useEffect(() => {
    const area = scroller.current
    if (!area) return
    const spy = () => {
      if (gliding.current) return
      const top = area.getBoundingClientRect().top + REACHED
      const end = area.scrollTop + area.clientHeight >= area.scrollHeight - 2
      let seen: SettingsTab = visibleTabs[0]!
      for (const id of visibleTabs) {
        const el = document.getElementById(sectionId(id))
        if (el && el.getBoundingClientRect().top <= top) seen = id
      }
      setCurrent(end ? visibleTabs[visibleTabs.length - 1]! : seen)
    }
    const settled = () => {
      gliding.current = false
      spy()
    }
    area.addEventListener('scroll', spy, { passive: true })
    area.addEventListener('scrollend', settled)
    return () => {
      area.removeEventListener('scroll', spy)
      area.removeEventListener('scrollend', settled)
    }
  }, [operator])

  // Search only visible categories. Use the same labels as the controls,
  // so terms like "cache" and the names of themes lead to the right place.
  const g = m.settings.general
  const appearance = m.common.appearance
  const terms: Partial<Record<SettingsTab, string[]>> = {
    profiles: operator ? [m.shell.profiles.create, m.shell.profiles.switch] : [],
    general: [g.version, m.shell.update.check, g.status, g.welcomeGuide, g.browserHistory, g.cache.local, g.cache.messages, g.cache.media, g.cache.clearAll, g.clearHistory, g.sharedHistory, m.common.restartBackend],
    redaction: [g.redactionSwitch, g.redactionNote, g.modelInput, g.originals, g.originalsNote],
    notifications: [...noticeKinds.map(k => m.notifications.settings.kinds[k]), m.notifications.settings.waiting, m.notifications.settings.results, m.notifications.settings.dock],
    language: [m.common.appearance.schemes.system, ...Object.values(m.common.language.names)],
    appearance: [appearance.theme, appearance.scheme, ...themes.map(k => appearance.themes[k].name), ...Object.values(appearance.schemes)],
    servers: [m.settings.servers.add, m.settings.servers.token, 'Cloudflare Access', m.settings.servers.url],
    permissions: [t.approval, m.settings.permissions.policy, m.settings.permissions.exceptions, ...Object.values(m.settings.permissions.policies).map((p) => p.label)],
    models: [m.settings.models.addProvider, m.settings.models.addModel, m.settings.models.card.default, m.settings.models.card.memory],
    environments: [m.conversation.environments.addEnvironment, m.conversation.environments.sandboxServices, m.conversation.environments.sandboxBaseDirectory],
    usage: [m.settings.usage.byDay, m.settings.usage.byWorkspace, m.settings.usage.byModel, m.settings.usage.byApi],
  }

  return (
    <NavPage
      title={t.title}
      scrollRef={scroller}
      wideNavOnly
      actions={
        <Picker<SettingsTab>
          label={t.find}
          value={current}
          filter={{ placeholder: t.find, empty: t.noMatches }}
          options={visibleTabs.map(id => {
            const { label, description } = t.sections[id]
            const Icon = sectionIcons[id]
            return {
              value: id,
              label: <span className="flex items-center gap-2"><Icon size={14} aria-hidden />{label}</span>,
              search: [label, description, ...(terms[id] ?? [])].join(' '),
              note: isAdminSettingsTab(id) ? t.adminOnly : undefined,
            }
          })}
          onChange={select}
          className="no-drag flex h-8 w-44 items-center gap-2 rounded-lg bg-surface px-3 text-ui text-fg-muted hover:text-fg focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
        >
          <Search size={14} aria-hidden />
          <span className="hidden @3xl/page:inline">{t.find}</span>
          <span className="truncate @3xl/page:hidden">{t.sections[current].label}</span>
          <ChevronDown size={14} className="ml-auto shrink-0" aria-hidden />
        </Picker>
      }
      nav={
        <>
          <SectionNav<SettingsTab> label={t.title} sections={personalSections} current={current} onSelect={select} />
          {adminSections.length > 0 && (
            <div className="mt-4 border-t border-line pt-3">
              <div className="mb-1.5 flex items-center gap-1.5 px-3 text-small font-medium text-fg-subtle">
                <Shield size={12} aria-hidden className="shrink-0" />
                <span>{t.adminGroup}</span>
              </div>
              <SectionNav<SettingsTab> label={t.adminGroup} sections={adminSections} current={current} onSelect={select} />
            </div>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-8">
        {visibleTabs.map((id) => {
          const { label, description } = t.sections[id]
          const adminOnly = isAdminSettingsTab(id)
          const Body = id === 'models' || id === 'environments' || id === 'servers' || id === 'general' ? null : bodies[id]
          return (
            <section
              key={id}
              id={sectionId(id)}
              aria-labelledby={`${sectionId(id)}-title`}
              // Leave room to keep the final section anchored when filtering down to a few items.
              className={cn('flex scroll-mt-5 flex-col gap-3', id === 'capabilities' && 'min-h-[calc(100vh-10.5rem)]')}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <h2 id={`${sectionId(id)}-title`} className="text-display text-fg">
                      {label}
                    </h2>
                    {adminOnly && (
                      <Badge>
                        <Shield size={12} aria-hidden className="shrink-0" />
                        {t.adminOnly}
                      </Badge>
                    )}
                  </div>
                  {description && <p className="text-ui text-fg-muted">{description}</p>}
                </div>
                {id === 'servers' && servers.add}
                {id === 'profiles' && operator && <NewProfileButton />}
                {id === 'environments' && (
                  <Button variant={addingEnvironment ? 'secondary' : 'primary'} size="sm" icon={!addingEnvironment && <Plus size={14} />}
                    aria-expanded={addingEnvironment} aria-controls="add-environment" onClick={() => setAddingEnvironment(!addingEnvironment)}>
                    {addingEnvironment ? m.common.cancel : m.conversation.environments.addEnvironment}
                  </Button>
                )}
                {id === 'models' && canAddProvider && (
                  <Button disabled={!connected} variant="primary" size="sm" icon={<Plus size={14} />} onClick={() => setEditingModel({ kind: 'provider' })}>
                    {m.settings.models.addProvider}
                  </Button>
                )}
              </div>
              {id === 'servers' ? <><ServersSection manager={servers} />{servers.dialog}</>
                : id === 'environments' ? <EnvironmentsSection adding={addingEnvironment} onAdded={() => setAddingEnvironment(false)} />
                : id === 'general' ? <General servers={servers.state} />
                : Body ? <Body /> : <ModelsSection editing={editingModel} setEditing={setEditingModel} />}
            </section>
          )
        })}
      </div>
    </NavPage>
  )
}

const sectionId = (id: SettingsTab) => `settings-${id}`

/** The permissions every conversation starts from; a workspace and a
 * conversation add their own above them. */
function Permissions() {
  const m = useT()
  const settings = useSettings((s) => s.settings)
  const profile = useProfile((s) => s.list.find((p) => p.id === s.current))
  const online = useConnection((s) => s.gateway === 'connected')
  if (!settings || !profile) return <p role="status" className="text-ui text-fg-muted">{online ? m.common.reading : m.shell.connection.reconnecting}</p>
  return <PermissionEditor key={profile.id} value={settings.permissions} inheritFrom={m.settings.permissions.fromOllupi}
    profile={{ name: profile.name.trim() || m.shell.profiles.unnamed, id: profile.id, online }} onSave={updateUserPermissions} />
}
