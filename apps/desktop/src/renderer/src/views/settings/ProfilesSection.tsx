import { errorMessage } from '@ollupi/client'
import { Button, cn, Dialog, Field, IconButton, Input } from '@ollupi/ui'
import { Check, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { Profile } from '../../../../shared/ipc'
import { createProfile, deleteProfile, profileName, renameProfile, switchProfile, useProfile } from '../../domains/profile'
import { useConnection } from '../../gateway/connection'
import { useT } from '../../i18n'

/** A fixed connection can rename only its own profile. An operator can
 * switch, create and remove other profiles. Names need not be unique. */
export function ProfilesSection() {
  const t = useT()
  const m = t.shell.profiles
  const { list, current, operator } = useProfile()
  const online = useConnection((s) => s.gateway === 'connected')
  const [editing, setEditing] = useState<Profile>()
  const [pending, setPending] = useState<{ id: string; action: 'delete' | 'switch' }>()
  const [error, setError] = useState<string>()
  const ordered = [...list.filter((p) => p.id === current), ...list.filter((p) => p.id !== current)]
  const disabled = !online || !!pending

  const change = async (profile: Profile, action: 'switch' | 'delete') => {
    if (disabled || !operator || profile.id === current) return
    const name = profileName(profile, m.unnamed)
    if (action === 'delete' && !confirm(m.deleteConfirm(`${name} · ${profile.id}`))) return
    setError(undefined)
    setPending({ id: profile.id, action })
    try {
      if (action === 'delete') await deleteProfile(profile)
      else await switchProfile(profile.id)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setPending(undefined)
    }
  }

  return (
    <>
      {ordered.length > 0 && (
        <ul className="management-card divide-y divide-line">
          {ordered.map((p) => {
            const active = p.id === current
            const name = profileName(p, m.unnamed)
            const target = `${name} · ${p.id}`
            return (
              <li key={p.id} className="flex min-h-16 items-center gap-3 px-4 py-3">
                <span aria-hidden className={cn('grid size-8 shrink-0 place-items-center rounded-full text-ui font-semibold',
                  active ? 'bg-ink text-ink-fg' : 'bg-surface text-fg-muted')}>
                  {Array.from(name)[0]?.toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-ui font-semibold" title={name}>{name}</div>
                  <div className="selectable truncate font-mono text-small text-fg-muted" title={p.id}>ID · {p.id}</div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {!active && operator && (
                    <IconButton size="sm" label={m.delete} hint={target} aria-label={`${m.delete} ${target}`} disabled={disabled}
                      className="hover:text-danger" onClick={() => void change(p, 'delete')}>
                      <Trash2 size={14} />
                    </IconButton>
                  )}
                  <IconButton size="sm" label={m.edit} hint={target} aria-label={`${m.edit} ${target}`} disabled={disabled} onClick={() => setEditing(p)}>
                    <Pencil size={14} />
                  </IconButton>
                  {active ? (
                    <span className="ml-1 flex min-w-16 items-center justify-center gap-1 text-small font-medium text-ink">
                      <Check size={14} aria-hidden />{m.current}
                    </span>
                  ) : operator && (
                    <Button size="sm" className="ml-1 min-w-16" aria-label={`${m.switch} ${target}`} disabled={disabled}
                      loading={pending?.action === 'switch' && pending.id === p.id} onClick={() => void change(p, 'switch')}>{m.switch}</Button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {!online ? <p role="status" className="text-small text-fg-muted">{t.shell.connection.reconnecting}</p>
        : !ordered.length ? <p role="status" className="text-small text-fg-muted">{m.empty}</p>
        : !operator && <p className="text-small text-fg-muted">{m.serverFixed}</p>}
      {error && <p role="alert" className="text-small wrap-anywhere text-danger">{error}</p>}
      {editing && list.some((p) => p.id === editing.id) && <ProfileDialog profile={editing} onClose={() => setEditing(undefined)} />}
    </>
  )
}

export function NewProfileButton() {
  const m = useT().shell.profiles
  const online = useConnection((s) => s.gateway === 'connected')
  const [making, setMaking] = useState(false)
  return (
    <>
      <Button size="sm" variant="primary" disabled={!online} icon={<Plus size={14} />} onClick={() => setMaking(true)}>{m.create}</Button>
      {making && <ProfileDialog onClose={() => setMaking(false)} />}
    </>
  )
}

function ProfileDialog({ profile, onClose }: { profile?: Profile; onClose(): void }) {
  const t = useT()
  const m = t.shell.profiles
  const online = useConnection((s) => s.gateway === 'connected')
  const [name, setName] = useState(profile?.name ?? '')
  const [saving, setSaving] = useState(false)
  const [created, setCreated] = useState<Profile>()
  const [error, setError] = useState<string>()
  const disabled = !online || saving || !name.trim() || name.trim() === profile?.name.trim()

  const save = async () => {
    if (disabled) return
    setSaving(true)
    setError(undefined)
    try {
      if (profile) await renameProfile(profile, name.trim())
      else {
        // If reconnecting failed after creation, retry the switch only.
        const next = created ?? await createProfile(name.trim())
        setCreated(next)
        await switchProfile(next.id)
      }
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog title={profile ? m.editTitle : m.createTitle}
      description={profile ? <span className="wrap-anywhere">{m.editDescription(profile.id)}</span> : created ? m.created : m.createDescription}
      closeLabel={t.common.close} onClose={onClose}
      footer={
        <>
          <Button size="lg" onClick={onClose}>{created ? t.common.close : t.common.cancel}</Button>
          <Button size="lg" variant="primary" loading={saving} disabled={disabled} onClick={() => void save()}>
            {profile ? t.common.save : created ? m.switch : m.createAndSwitch}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label={m.name}>
          <Input size="lg" value={name} placeholder={m.namePlaceholder} maxLength={120} readOnly={saving || !!created}
            onChange={(e) => { setName(e.target.value); setError(undefined) }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); void save() } }} />
        </Field>
        {!online && <p role="status" className="text-small text-fg-muted">{t.shell.connection.reconnecting}</p>}
        {error && <p role="alert" className="text-small wrap-anywhere text-danger">{error}</p>}
      </div>
    </Dialog>
  )
}
