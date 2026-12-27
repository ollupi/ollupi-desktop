// The models the deployment serves: ollupi's catalog, the providers every
// profile runs on, each an API of one type (OpenAI compatible, Anthropic or
// Gemini) with its account and key, and the models it serves. The operator
// sets it whole over the gateway; ollupi checks it, and new turns run on it
// at once. A connection that is not the operator's only chooses among the
// models. Which model this profile's conversations start with is its own
// choice, kept in its settings.

import { formatTokens } from '@ollupi/core'
import { Badge, Button, Callout, cn, EmptyState, IconButton, ListSkeleton } from '@ollupi/ui'
import { ChevronRight, Cpu, KeyRound, Pencil, Plus, RotateCw, Star, Trash2 } from 'lucide-react'
import { useId, useState } from 'react'
import { saveCatalog, useCatalog } from '../../domains/catalog'
import { addModels, addProvider, apiTypeOf, cannotRemove, cannotRemoveProvider, editModel, editProvider, modelId, modelsOf, removeModel, removeProvider, type Provider, type ProviderModel } from '../../domains/providers'
import { useBalance } from '../../domains/balance'
import { useModels } from '../../domains/models'
import { notify } from '../../domains/notices'
import { setStartModel, useSettings } from '../../domains/settings'
import { FIELDS, leaning } from '../common/areas'
import { useLocale, useT } from '../../i18n'
import { ProviderDialog } from './ProviderDialog'
import { ModelDialog } from './ModelDialog'

export type Editing = { kind: 'provider'; index?: number } | { kind: 'model'; provider: number; index?: number }

interface EditorProps {
  editing: Editing | undefined
  setEditing(value: Editing | undefined): void
}

export function ModelsSection(props: EditorProps) {
  const operator = useCatalog((s) => s.operator)
  if (operator === false) return <ChooseModels />
  return <Catalog {...props} />
}

/** The catalog, which this connection may change. */
function Catalog({ editing, setEditing }: EditorProps) {
  const m = useT()
  const providers = useCatalog((s) => s.list)
  const start = useModels((s) => s.fallback)
  const learnModel = useSettings((s) => s.settings?.learnModel)

  if (!providers) {
    // Nothing read yet: the list's own shape, without the add button it would
    // put at the end of an empty page.
    return (
      <div role="status" aria-label={m.settings.models.loading}>
        <ListSkeleton rows={2} row="h-20 rounded-2xl" />
      </div>
    )
  }

  /** Saves the catalog as an edit leaves it; true when ollupi took it. */
  const save = (next: Provider[]): Promise<boolean> => saveCatalog(next)

  return (
    <>
      {providers.length === 0 ? (
        // Nothing to list yet: say what goes here, and put the one way in
        // where the list would start.
        <EmptyState
          icon={<Cpu size={20} />}
          title={m.settings.models.noProviders.title}
          action={
            <Button icon={<Plus size={14} />} onClick={() => setEditing({ kind: 'provider' })}>
              {m.settings.models.addProvider}
            </Button>
          }
        >
          {m.settings.models.noProviders.hint}
        </EmptyState>
      ) : (
        <>
          {providers.map((p, i) => (
            <ProviderCard
              key={`${i}:${p.id}`}
              provider={p}
              start={start}
              memoryModel={learnModel || undefined}
              onEdit={() => setEditing({ kind: 'provider', index: i })}
              onRemove={() => {
                const reason = cannotRemoveProvider(providers, i)
                if (reason) return notify(m.errors.modelRemoval[reason], 'info')
                if (confirm(m.settings.models.confirmRemoveProvider(p.id, m.settings.models.renamed))) void save(removeProvider(providers, i))
              }}
              onAddModel={() => setEditing({ kind: 'model', provider: i })}
              onEditModel={(j) => setEditing({ kind: 'model', provider: i, index: j })}
              onRemoveModel={(j) => {
                const reason = cannotRemove(providers)
                if (reason) return notify(m.errors.modelRemoval[reason], 'info')
                if (confirm(m.settings.models.confirmRemoveModel(modelId(p.id, modelsOf(p)[j]!.name), m.settings.models.renamed))) void save(removeModel(providers, i, j))
              }}
              onMakeDefault={(j) => void setStartModel(modelId(p.id, modelsOf(p)[j]!.name))}
            />
          ))}
        </>
      )}
      {editing?.kind === 'provider' && (
        <ProviderDialog
          provider={editing.index === undefined ? undefined : providers[editing.index]}
          taken={providers.filter((_, i) => i !== editing.index).map((p) => p.id)}
          onClose={() => setEditing(undefined)}
          onSave={async (fields, added) => {
            const next = editing.index === undefined
              ? addProvider(providers, fields, added)
              : addModels(editProvider(providers, editing.index, fields), editing.index, added)
            if (await save(next)) setEditing(undefined)
          }}
        />
      )}
      {editing?.kind === 'model' && (
        <ModelDialog
          provider={providers[editing.provider]!}
          model={editing.index === undefined ? undefined : modelsOf(providers[editing.provider]!)[editing.index]}
          taken={modelsOf(providers[editing.provider]!).filter((_, i) => i !== editing.index).map((m) => m.name)}
          onClose={() => setEditing(undefined)}
          onSave={async (fields) => {
            const next = editing.index === undefined
              ? addModels(providers, editing.provider, [fields])
              : editModel(providers, editing.provider, editing.index, fields)
            if (await save(next)) setEditing(undefined)
          }}
        />
      )}
    </>
  )
}

/** The models a connection that is not the operator's chooses among: which
 * one this profile's conversations start with is its own. */
function ChooseModels() {
  const m = useT()
  const c = m.settings.models.card
  const list = useModels((s) => s.list)
  const start = useModels((s) => s.fallback)
  const learnModel = useSettings((s) => s.settings?.learnModel)
  return (
    <>
      <Callout>{m.settings.models.readOnly}</Callout>
      {list.length === 0 ? (
        <EmptyState icon={<Cpu size={20} />} title={m.settings.models.noModels.title}>
          {m.settings.models.noModels.hint}
        </EmptyState>
      ) : (
        <ul className="management-card flex flex-col divide-y divide-line">
          {list.map((model) => {
            const isDefault = model.connection === start
            return (
              <li key={model.connection} className="flex items-center gap-3 px-4 py-2.5">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="selectable truncate text-ui font-semibold text-fg">{model.connection}</span>
                  {isDefault && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-ink/10 px-2 py-0.5 text-caption font-semibold text-ink"><Star size={12} fill="currentColor" aria-hidden />{c.default}</span>}
                  {learnModel === model.connection && <Badge>{c.memory}</Badge>}
                </div>
                {!isDefault && (
                  <IconButton label={c.makeDefault(model.connection)} size="sm" onClick={() => void setStartModel(model.connection)}>
                    <Star size={14} />
                  </IconButton>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

/** The account's balance, for providers whose API tells it; nothing for
 * the rest. */
function ProviderBalance({ baseUrl, apiKey }: { baseUrl: string; apiKey: string }) {
  const c = useT().settings.models.card
  const locale = useLocale((s) => s.locale)
  const { balance, loading, refresh } = useBalance(baseUrl, apiKey)
  if (!balance) return null
  // An account in two currencies usually holds money in one: an empty one is
  // left out, unless every one is empty.
  const held = balance.amounts.filter((a) => a.amount !== 0)
  const shown = held.length ? held : balance.amounts.slice(0, 1)
  const amount = shown.map((a) => new Intl.NumberFormat(locale, { style: 'currency', currency: a.currency }).format(a.amount)).join(' · ')
  return (
    <>
      <span aria-hidden>·</span>
      <span className="selectable tabular-nums">{c.balance(amount)}</span>
      <IconButton label={c.refreshBalance} size="sm" className="size-5" disabled={loading} onClick={refresh}>
        <RotateCw size={12} className={cn(loading && 'animate-spin')} />
      </IconButton>
    </>
  )
}

/** A provider with more models than this starts folded. */
const UNFOLDED_MODELS = 5

function ProviderCard({
  provider: p,
  start,
  memoryModel,
  onEdit,
  onRemove,
  onAddModel,
  onEditModel,
  onRemoveModel,
  onMakeDefault,
}: {
  provider: Provider
  /** The model this profile's conversations start with. */
  start: string
  /** The model that learns this profile's memories, if it chose one. */
  memoryModel: string | undefined
  onEdit(): void
  onRemove(): void
  onAddModel(): void
  onEditModel(index: number): void
  onRemoveModel(index: number): void
  onMakeDefault(index: number): void
}) {
  const m = useT()
  const c = m.settings.models.card
  const names = modelsOf(p)
  const [open, setOpen] = useState(names.length <= UNFOLDED_MODELS)
  const listId = useId()
  return (
    <section className="management-card flex flex-col">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3.5">
        <span aria-hidden className={cn('grid size-10 place-items-center rounded-lg text-display text-fg', FIELDS[leaning(p.id)])}>
          {Array.from(p.id)[0]?.toUpperCase()}
        </span>
        <div className="min-w-32 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="selectable min-w-0 truncate text-title text-fg" title={p.id}>{p.id}</h2>
            <Badge>{m.settings.models.types[apiTypeOf(p)].label}</Badge>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-fg-muted">
            <span className="selectable min-w-0 truncate" title={p.baseUrl}>{p.baseUrl || c.noBaseUrl}</span>
            <span className="flex items-center gap-1">
              <KeyRound size={12} aria-hidden />
              {p.apiKey ? c.keySet : c.noKey}
            </span>
            <ProviderBalance baseUrl={p.baseUrl ?? ''} apiKey={p.apiKey ?? ''} />
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="secondary" icon={<Plus size={14} />} onClick={onAddModel}>
            {m.settings.models.addModel}
          </Button>
          <IconButton label={c.edit(p.id)} size="sm" onClick={onEdit}>
            <Pencil size={14} />
          </IconButton>
          <IconButton label={c.remove(p.id)} size="sm" onClick={onRemove}>
            <Trash2 size={14} />
          </IconButton>
        </div>
      </div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => setOpen(!open)}
        className={cn('flex items-center gap-1.5 border-t border-line bg-surface px-4 py-2 text-left text-small font-medium text-fg-muted hover:bg-hover focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none', !open && 'rounded-b-xl')}
      >
        <ChevronRight size={14} aria-hidden className={cn('shrink-0 transition duration-160 ease-standard', open && 'rotate-90')} />
        {c.models(names.length)}
        {!open && names.some((model) => modelId(p.id, model.name) === start) && <Badge>{c.default}</Badge>}
      </button>
      {open && (
        <ul id={listId} className="mx-4 flex flex-col divide-y divide-line">
          {names.map((model, i) => {
            const id = modelId(p.id, model.name)
            const isDefault = id === start
            return (
              <li key={`${i}:${model.name}`} className="flex items-center gap-1 py-3 pl-5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="selectable min-w-0 truncate text-ui font-semibold text-fg" title={model.name}>{model.name}</span>
                    {isDefault && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-ink/10 px-2 py-0.5 text-caption font-semibold text-ink"><Star size={12} fill="currentColor" aria-hidden />{c.default}</span>}
                    {memoryModel === id && <Badge>{c.memory}</Badge>}
                  </div>
                  <ModelDetails model={model} />
                </div>
                {!isDefault && (
                  <IconButton label={c.makeDefault(id)} size="sm" onClick={() => onMakeDefault(i)}>
                    <Star size={14} />
                  </IconButton>
                )}
                <IconButton label={c.edit(id)} size="sm" onClick={() => onEditModel(i)}>
                  <Pencil size={14} />
                </IconButton>
                <IconButton label={c.remove(id)} size="sm" onClick={() => onRemoveModel(i)}>
                  <Trash2 size={14} />
                </IconButton>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function ModelDetails({ model }: { model: ProviderModel }) {
  const d = useT().settings.models.details
  // What the model can do, in words; the exact limits are in its editor.
  const parts = [
    model.images ? d.images : undefined,
    model.thinking === true ? d.thinkingOn : model.thinking === false ? d.thinkingOff : undefined,
    d.limits(formatTokens(model.limits.input ?? model.limits.context), model.limits.output ? formatTokens(model.limits.output) : undefined),
    model.calls ? d.calls(model.calls) : undefined,
  ].filter(Boolean)
  if (parts.length === 0) return null
  return <div className="mt-0.5 text-small text-fg-subtle">{parts.join(' · ')}</div>
}
