// The models the deployment serves: ollupi's catalog, the providers every
// profile runs on, each an API of one type (OpenAI compatible, Anthropic or
// Gemini) with its account and key, and the models it serves. The operator
// sets it whole over the gateway; ollupi checks it, and new turns run on it
// at once. A connection that is not the operator's only chooses among the
// models. Which model this profile's conversations start with is its own
// choice, kept in its settings.

import { formatTokens } from '@ollupi/core'
import { Button, Callout, cn, EmptyState, IconButton, ListSkeleton } from '@ollupi/ui'
import { Brain, ChevronRight, Cpu, KeyRound, Pencil, Plus, RotateCw, Search, Star, Trash2, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useConnection } from '../../gateway/connection'
import { modelName, providerOf } from '../common/modelName'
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
  const reconnecting = useT().shell.connection.reconnecting
  const operator = useCatalog((s) => s.operator)
  const connected = useConnection((s) => s.gateway === 'connected')
  return (
    <>
      {!connected && <p role="status" className="text-small text-fg-muted">{reconnecting}</p>}
      {operator === false ? <ChooseModels /> : <Catalog {...props} />}
    </>
  )
}

/** Searching only changes visibility. The original indices are used for all edits. */
function ModelFilter({ query, onChange, count }: { query: string; onChange(value: string): void; count: number }) {
  const m = useT()
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="flex items-center gap-3">
      <div className="management-card flex h-9 min-w-0 flex-1 items-center gap-2 px-3 focus-within:ring-3 focus-within:ring-focus">
        <Search size={15} aria-hidden className="shrink-0 text-fg-muted" />
        <input
          ref={input}
          value={query}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !event.nativeEvent.isComposing && query) {
              event.preventDefault()
              onChange('')
            }
          }}
          aria-label={m.settings.models.find}
          placeholder={m.settings.models.find}
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-ui text-fg outline-none placeholder:text-fg-muted"
        />
        {query && <IconButton label={m.search.clear} size="sm" onClick={() => {
          onChange('')
          input.current?.focus()
        }}><X size={14} /></IconButton>}
      </div>
      <span role="status" className="text-small text-fg-muted tabular-nums">{m.settings.models.card.models(count)}</span>
    </div>
  )
}

function ModelRoles({ id, start, memory }: { id: string; start: string; memory?: string }) {
  const c = useT().settings.models.card
  return (
    <>
      {id === start && <span className="inline-flex items-center gap-1 text-small font-medium text-ink"><Star size={13} fill="currentColor" aria-hidden />{c.default}</span>}
      {id === memory && <span className="inline-flex items-center gap-1 text-small text-fg-muted"><Brain size={13} aria-hidden />{c.memory}</span>}
    </>
  )
}

/** The catalog, which this connection may change. */
function Catalog({ editing, setEditing }: EditorProps) {
  const m = useT()
  const providers = useCatalog((s) => s.list)
  const [query, setQuery] = useState('')
  const filter = query.trim().toLowerCase()
  const online = useConnection((s) => s.gateway === 'connected')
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

  const groups = providers.map((provider, index) => ({
    provider,
    index,
    matches: modelsOf(provider).flatMap((model, i) =>
      modelId(provider.id, model.name).toLowerCase().includes(filter) ? [{ model, i }] : []),
  }))
  const count = groups.reduce((n, group) => n + group.matches.length, 0)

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
            <Button disabled={!online} icon={<Plus size={14} />} onClick={() => setEditing({ kind: 'provider' })}>
              {m.settings.models.addProvider}
            </Button>
          }
        >
          {m.settings.models.noProviders.hint}
        </EmptyState>
      ) : (
        <>
          {(query || count > UNFOLDED_MODELS) && <ModelFilter query={query} onChange={setQuery} count={count} />}
          {filter && !count && <p className="text-ui text-fg-muted">{m.settings.models.noMatches}</p>}
          {groups.map(({ provider: p, index: i, matches }) => (!filter || matches.length > 0) && (
            <ProviderCard
              key={`${i}:${p.id}`}
              provider={p}
              matches={matches}
              filtering={!!filter}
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
  const list = useModels((s) => s.list)
  const start = useModels((s) => s.fallback)
  const learnModel = useSettings((s) => s.settings?.learnModel)
  const [query, setQuery] = useState('')
  const online = useConnection((s) => s.gateway === 'connected')
  const shown = list.filter((model) => model.connection.toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <>
      <Callout>{m.settings.models.readOnly}</Callout>
      {(query || list.length > UNFOLDED_MODELS) && <ModelFilter query={query} onChange={setQuery} count={shown.length} />}
      {list.length === 0 ? (
        <EmptyState icon={<Cpu size={20} />} title={m.settings.models.noModels.title}>
          {m.settings.models.noModels.hint}
        </EmptyState>
      ) : !shown.length ? (
        <p className="text-ui text-fg-muted">{m.settings.models.noMatches}</p>
      ) : (
        <ul className="management-card divide-y divide-line">
          {shown.map(({ connection }) => (
            <li key={connection} className="flex items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="selectable text-ui font-semibold wrap-anywhere text-fg">{modelName(connection)}</span>
                  <ModelRoles id={connection} start={start} memory={learnModel} />
                </div>
                <span className="text-small wrap-anywhere text-fg-muted">{providerOf(connection)}</span>
              </div>
              {connection !== start && (
                <IconButton disabled={!online} label={m.settings.models.card.makeDefault(connection)} size="sm" onClick={() => void setStartModel(connection)}>
                  <Star size={14} />
                </IconButton>
              )}
            </li>
          ))}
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
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className="selectable tabular-nums">{c.balance(amount)}</span>
      <IconButton label={c.refreshBalance} size="sm" className="size-5" disabled={loading} onClick={refresh}>
        <RotateCw size={12} className={cn(loading && 'animate-spin')} />
      </IconButton>
    </span>
  )
}

/** A provider with more models than this starts folded. */
const UNFOLDED_MODELS = 5

function ProviderCard({
  provider: p,
  matches,
  filtering,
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
  matches: { model: ProviderModel; i: number }[]
  filtering: boolean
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
  const online = useConnection((s) => s.gateway === 'connected')
  const [expanded, setExpanded] = useState(modelsOf(p).length <= UNFOLDED_MODELS)
  const open = filtering || expanded
  const listId = useId()
  const assigned = matches.filter(({ model }) => {
    const id = modelId(p.id, model.name)
    return id === start || id === memoryModel
  })
  return (
    <section className="management-card min-w-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
        <span aria-hidden className={cn('grid size-9 shrink-0 place-items-center rounded-lg text-title text-fg', FIELDS[leaning(p.id)])}>
          {Array.from(p.id)[0]?.toUpperCase()}
        </span>
        <div className="min-w-32 flex-1">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            disabled={filtering}
            onClick={() => setExpanded(!expanded)}
            className="flex max-w-full items-center gap-2 rounded-md text-left enabled:hover:text-ink focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
          >
            <span className="min-w-0 truncate text-title" title={p.id}>{p.id}</span>
            <span className="shrink-0 text-small text-fg-muted tabular-nums">{c.models(matches.length)}</span>
            {!filtering && <ChevronRight size={14} aria-hidden className={cn('shrink-0 text-fg-muted', open && 'rotate-90')} />}
          </button>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-fg-muted">
            <span title={p.baseUrl || c.noBaseUrl}>{m.settings.models.types[apiTypeOf(p)].label}</span>
            <span className="inline-flex items-center gap-1"><KeyRound size={12} aria-hidden />{p.apiKey ? c.keySet : c.noKey}</span>
            <ProviderBalance baseUrl={p.baseUrl ?? ''} apiKey={p.apiKey ?? ''} />
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button disabled={!online} size="sm" icon={<Plus size={14} />} onClick={onAddModel}>{m.settings.models.addModel}</Button>
          <IconButton disabled={!online} label={c.edit(p.id)} size="sm" onClick={onEdit}><Pencil size={14} /></IconButton>
          <IconButton disabled={!online} className="hover:text-danger" label={c.remove(p.id)} size="sm" onClick={onRemove}><Trash2 size={14} /></IconButton>
        </div>
      </div>
      {!open && assigned.length > 0 && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 px-4 pb-3 pl-16">
          {assigned.map(({ model }) => (
            <span key={model.name} className="inline-flex flex-wrap items-center gap-2 text-small wrap-anywhere">
              <ModelRoles id={modelId(p.id, model.name)} start={start} memory={memoryModel} />
              {model.name}
            </span>
          ))}
        </div>
      )}
      {open && (
        <ul id={listId} className="divide-y divide-line border-t border-line">
          {matches.map(({ model, i }) => {
            const id = modelId(p.id, model.name)
            return (
              <li key={id} className="flex items-center gap-1 py-3 pr-4 pl-16">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="selectable text-ui font-semibold wrap-anywhere text-fg">{model.name}</span>
                    <ModelRoles id={id} start={start} memory={memoryModel} />
                  </div>
                  <ModelDetails model={model} />
                </div>
                {id !== start && (
                  <IconButton disabled={!online} label={c.makeDefault(id)} size="sm" onClick={() => onMakeDefault(i)}>
                    <Star size={14} />
                  </IconButton>
                )}
                <IconButton disabled={!online} label={c.edit(id)} size="sm" onClick={() => onEditModel(i)}><Pencil size={14} /></IconButton>
                <IconButton disabled={!online} className="hover:text-danger" label={c.remove(id)} size="sm" onClick={() => onRemoveModel(i)}><Trash2 size={14} /></IconButton>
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
    model.limits.input ? d.input(formatTokens(model.limits.input)) : d.context(formatTokens(model.limits.context)),
    model.limits.output ? d.output(formatTokens(model.limits.output)) : d.autoOutput,
    model.calls ? d.calls(model.calls) : undefined,
  ].filter(Boolean)
  if (parts.length === 0) return null
  return <div className="mt-1 text-small text-fg-muted">{parts.join(' · ')}</div>
}
