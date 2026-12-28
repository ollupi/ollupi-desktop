// Edits one layer of permission.Settings (a profile's, workspace's or thread's).
// Layers resolve by permission.Resolve: the most specific approval policy
// wins and allow/escalate/ask/deny rules accumulate, so a layer adds rules
// but never lifts a deny above it. An unset policy inherits: the field is
// left out. Deny and ask are decided before allow and escalate; an escalate
// rule lets a call run without asking also when it needs full access.

import type { ApprovalPolicy, PermissionSettings } from '@ollupi/protocol'
import { Button, cn, Field, Select, Textarea } from '@ollupi/ui'
import { ChevronRight, MessageSquare, ShieldAlert, UserRound } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { approvalPolicies, defaultPermissionMode, permissionMode, type PermissionMode } from '../../domains/permissionModes'
import { useT } from '../../i18n'

const INHERIT = ''

type RuleKind = 'allow' | 'escalate' | 'ask' | 'deny'

/** From what runs most freely to what never runs. */
const kinds: RuleKind[] = ['allow', 'escalate', 'ask', 'deny']

export function PermissionEditor({
  value,
  inheritFrom,
  profile,
  panel,
  workspace,
  onSave,
}: {
  value: PermissionSettings
  inheritFrom: string
  profile?: { name: string; id: string; online: boolean }
  panel?: { title: string; inherited?: ApprovalPolicy; online: boolean }
  workspace?: { inherited?: ApprovalPolicy; online: boolean; onDirty(dirty: boolean): void }
  onSave(settings: PermissionSettings): Promise<boolean>
}) {
  const m = useT()
  const [policy, setPolicy] = useState<PermissionMode | typeof INHERIT>(permissionMode(value.approvalPolicy) ?? INHERIT)
  const [rules, setRules] = useState<Record<RuleKind, string>>({
    allow: (value.permissions.allow ?? []).join('\n'),
    escalate: (value.permissions.escalate ?? []).join('\n'),
    ask: (value.permissions.ask ?? []).join('\n'),
    deny: (value.permissions.deny ?? []).join('\n'),
  })
  const [saving, setSaving] = useState(false)
  const initialCount = kinds.reduce((n, k) => n + (value.permissions[k]?.length ?? 0), 0)
  // The policy is enough for most people; rules already written stay in view.
  const [exceptions, setExceptions] = useState(initialCount > 0)
  const exceptionsId = useId()

  const lines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean)
  const next: PermissionSettings = {
    ...(policy === INHERIT ? {} : { approvalPolicy: policy }),
    permissions: { allow: lines(rules.allow), escalate: lines(rules.escalate), ask: lines(rules.ask), deny: lines(rules.deny) },
  }
  const count = kinds.reduce((n, kind) => n + (next.permissions[kind]?.length ?? 0), 0)
  const t = m.settings.permissions
  // Inherit previews the effective mode but still omits approvalPolicy on save.
  const policies = approvalPolicies(m)
  const source = profile ? defaultPermissionMode : (panel ?? workspace)?.inherited
  const inherited = policies.find((p) => p.value === permissionMode(source))
  const selected = policy || inherited?.value
  const hint = selected ? (
    <>
      {!policy && <span className="block text-fg-muted">{t.inheritHint(inheritFrom)}</span>}
      {m.conversation.composer.approvalHints[selected]}
    </>
  ) : t.inheritHint(inheritFrom)
  const offline = (panel ?? workspace ?? profile)?.online === false
  // Saved settings come back as value, so the button rests until the next edit.
  const unchanged =
    (next.approvalPolicy ?? INHERIT) === (permissionMode(value.approvalPolicy) ?? INHERIT) &&
    kinds.every((k) => (next.permissions[k] ?? []).join('\n') === (value.permissions[k] ?? []).join('\n'))

  const onDirty = workspace?.onDirty
  useEffect(() => { onDirty?.(!unchanged) }, [onDirty, unchanged])

  const save = async () => {
    if (unchanged || saving || offline) return
    setSaving(true)
    try {
      await onSave(next)
    } finally {
      setSaving(false)
    }
  }

  const mode = (
    <Select
      value={policy}
      aria-label={t.policy}
      disabled={saving}
      className={cn('min-w-0', selected === 'full-access' && 'bg-warning-soft text-warning')}
      onChange={(e) => setPolicy(e.target.value as PermissionMode | typeof INHERIT)}
    >
      <option value={INHERIT}>{inherited ? `${t.inherit} · ${inherited.label}` : t.inherit}</option>
      {policies.map((p) => (
        <option key={p.value} value={p.value}>{p.label}</option>
      ))}
    </Select>
  )
  const fields = (
    <>
      {panel && (
        <div className="flex flex-col gap-1">
          <h3 className="flex items-start gap-2 text-ui font-semibold">
            <MessageSquare size={16} aria-hidden className="mt-0.5 shrink-0 text-fg-muted" />
            <span className="line-clamp-2 wrap-anywhere" title={panel.title}>{panel.title}</span>
          </h3>
          <p className="text-small text-fg-muted">{t.thread.intro}</p>
        </div>
      )}
      {profile ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex min-w-32 flex-1 items-center gap-2">
              <UserRound size={16} className="shrink-0 text-fg-muted" aria-hidden />
              <span className="truncate text-ui font-semibold" title={profile.name}>{profile.name}</span>
              <span className="max-w-[45%] truncate font-mono text-small text-fg-muted" title={profile.id}>ID · {profile.id}</span>
            </div>
            <label className="flex max-w-full items-center gap-2 text-small text-fg-muted">
              <span className="shrink-0">{t.policy}</span>
              {mode}
            </label>
          </div>
          <div className={cn('flex items-start gap-2 text-small text-fg-muted', selected === 'full-access' && 'text-warning')}>
            {selected === 'full-access' && <ShieldAlert size={16} aria-hidden className="shrink-0" />}
            {policies.find((p) => p.value === selected)?.hint}
          </div>
        </div>
      ) : (
        <Field label={t.policy} hint={hint}>{mode}</Field>
      )}
      <div className={cn('flex flex-col border-t border-line', profile ? 'gap-1 pt-2' : workspace ? 'gap-2 pt-2' : 'gap-3 pt-3')}>
        <button
          type="button"
          aria-expanded={exceptions}
          aria-controls={exceptionsId}
          onClick={() => setExceptions(!exceptions)}
          className="flex min-h-7 items-center gap-2 rounded-lg text-left text-ui font-medium text-fg transition-colors hover:bg-hover focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
        >
          <span className="flex-1">{profile ? t.profileRules : panel ? t.thread.rules : t.exceptions}</span>
          {count > 0 && <span className="text-small font-normal text-fg-muted tabular-nums">{t.exceptionsCount(count)}</span>}
          <ChevronRight size={14} aria-hidden className={cn('shrink-0 text-fg-muted motion-safe:transition-transform', exceptions && 'rotate-90')} />
        </button>
        {exceptions && (
          <div id={exceptionsId} className={cn('flex flex-col', profile ? 'gap-0' : workspace ? 'gap-1' : 'gap-2')}>
            <p className="text-small text-fg-muted">{t.thread.ruleHint}</p>
            {kinds.map((kind) => {
              const field = t.kinds[kind]
              const n = next.permissions[kind]?.length ?? 0
              const input = (
                <Textarea
                  rows={Math.max(2, Math.min(5, n))}
                  aria-label={field.label}
                  disabled={saving}
                  spellCheck={false}
                  className="min-w-0 font-mono text-small"
                  value={rules[kind]}
                  onChange={(e) => setRules({ ...rules, [kind]: e.target.value })}
                  placeholder={t.rulesPlaceholder}
                />
              )
              return (
                <details key={kind} className="group/rule">
                  <summary tabIndex={0} className="flex min-h-7 cursor-pointer list-none items-center gap-2 rounded-lg text-ui hover:bg-hover focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none">
                    {kind === 'escalate' && <ShieldAlert size={14} aria-hidden className={cn('shrink-0', n > 0 ? 'text-warning' : 'text-fg-muted')} />}
                    <span className={cn(!profile && 'flex-1', kind === 'escalate' && n > 0 && 'text-warning')}>{field.label}</span>
                    {profile && <span className="min-w-0 flex-1 truncate text-right font-mono text-small text-fg-muted">{next.permissions[kind]?.[0]}</span>}
                    <span className="text-small text-fg-muted tabular-nums">{n}</span>
                    <ChevronRight size={14} aria-hidden className="shrink-0 text-fg-muted motion-safe:transition-transform group-open/rule:rotate-90" />
                  </summary>
                  <div className="mt-2 flex flex-col gap-2">
                    <p className="text-small text-fg-muted">{field.hint}</p>
                    {profile && <p className="text-small text-fg-muted">{t.exceptionsHint}</p>}
                    {input}
                  </div>
                </details>
              )
            })}
          </div>
        )}
      </div>
    </>
  )
  const action = (
    <Button variant="primary" disabled={unchanged || offline} loading={saving} onClick={() => void save()}>
      {t.save}
    </Button>
  )
  if (profile) return (
    <div className="management-card flex flex-col gap-3 px-4 pt-4">
      {fields}
      <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-line bg-raised py-3">
        <span role="status" className="text-small text-fg-muted">
          {offline ? t.thread.offline : !unchanged ? t.thread.unsaved : t.profileScope}
        </span>
        {action}
      </div>
    </div>
  )
  if (!panel) return (
    <div className={cn('flex flex-col', workspace ? 'gap-2' : 'gap-4')}>
      {fields}
      <div className={cn('flex flex-wrap items-center justify-end gap-2', workspace && 'sticky bottom-0 bg-raised py-1')}>
        {workspace && !unchanged && <span role="status" className="mr-auto text-small text-fg-muted">{t.thread.unsaved}</span>}
        {action}
      </div>
    </div>
  )

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-2 pb-4">{fields}</div>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3">
        <span role="status" className="text-small text-fg-muted">{offline ? t.thread.offline : unchanged ? t.thread.scope : t.thread.unsaved}</span>
        {action}
      </div>
    </>
  )
}
