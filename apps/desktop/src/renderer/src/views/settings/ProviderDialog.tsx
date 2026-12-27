import { Button, Checkbox, cn, Details, Dialog, Field, IconButton, Input, Select, Spinner } from '@ollupi/ui'
import { Eye, EyeOff, RotateCw } from 'lucide-react'
import { useState } from 'react'
import { apiTypes, type ApiType, type ListedModel } from '../../../../shared/ipc'
import { apiTypeOf, imagesByDefault, limitsOf, modelsOf, type ModelFields, type Provider, type ProviderFields, type TypedLimits } from '../../domains/providers'
import { useModelList, type ModelListState } from '../../domains/modelList'
import { useT } from '../../i18n'
import { SaveBlocked, LimitInputs, typedLimit, useModelForm } from './ModelDialog'

export function ProviderDialog({
  provider,
  taken,
  onClose,
  onSave,
}: {
  provider: Provider | undefined
  /** The other providers' names; names are unique. */
  taken: string[]
  onClose(): void
  /** The models to add: a new provider's, of which it serves at least one,
   * or more for an existing one. */
  onSave(fields: ProviderFields, models: ModelFields[]): Promise<void>
}) {
  const m = useT()
  const t = m.settings.models.provider
  const [name, setName] = useState(provider?.id ?? '')
  const [type, setType] = useState<ApiType>(provider ? apiTypeOf(provider) : 'openai')
  const [baseUrl, setBaseUrl] = useState(provider?.baseUrl ?? '')
  // A new provider starts from a preset: one picked fills in the name, the
  // API and its address, so only the key is left; Other shows every field.
  const [preset, setPreset] = useState<PresetId>()
  const choose = (id: PresetId) => {
    setPreset(id)
    const p = presets.find((x) => x.id === id)!
    if (!p.type) return
    let n: string = p.id
    for (let i = 2; taken.includes(n); i++) n = `${p.id}-${i}`
    setName(n)
    setType(p.type)
    setBaseUrl(p.baseUrl ?? '')
  }
  const custom = !!provider || preset === 'other'
  const [apiKey, setApiKey] = useState(provider?.apiKey ?? '')
  const [showKey, setShowKey] = useState(false)
  const first = useModelForm(name.trim() || 'provider', type, undefined, [])
  const { list, retry } = useModelList(type, baseUrl, apiKey)
  // The checked models, each with its limits as typed.
  const [picked, setPicked] = useState<Picked>({})
  const [saving, setSaving] = useState(false)

  const trimmed = name.trim()
  const nameError = !trimmed ? t.required : trimmed.includes('/') ? t.noSlash : taken.includes(trimmed) ? t.taken : undefined
  const renamed = provider && trimmed !== provider.id && modelsOf(provider).length > 0
  const served = (provider?.models ?? []).map((m) => m.name)
  // Listed models the provider does not serve yet, in the list's order.
  const offered = list.status === 'listed' ? list.models.filter((m) => !served.includes(m.name)) : []
  const chosen = offered.map((m) => m.name).filter((n) => picked[n])
  const chosenModels = chosen.flatMap((n): ModelFields[] => {
    const limits = limitsOf(picked[n]!)
    return limits ? [{ name: n, calls: undefined, thinking: undefined, images: imagesByDefault(type), limits }] : []
  })
  // A new provider's models come from the list when the API gives one;
  // otherwise its first model is typed in.
  const fromList = !provider && offered.length > 0
  const badLimits = chosen.length - chosenModels.length
  // Said beside the button: the field at fault may be scrolled out of view.
  const blocked = !provider && !preset
    ? t.chooseFirst
    : !custom && !apiKey.trim()
    ? t.keyFirst
    : nameError
    ? t.blockedField(t.name, nameError)
    : badLimits > 0
      ? t.badLimits(badLimits)
      : provider
        ? undefined
        : fromList
          ? chosen.length === 0
            ? t.noneChosen
            : undefined
          : first.problem

  const save = async () => {
    setSaving(true)
    await onSave(
      { provider: trimmed, type, baseUrl: baseUrl.trim(), apiKey: apiKey.trim() },
      fromList || provider ? chosenModels : [first.fields],
    )
    setSaving(false)
  }

  return (
    <Dialog
      title={provider ? t.editTitle(provider.id) : t.addTitle}
      closeLabel={m.common.close}
      onClose={onClose}
      footer={
        <>
          <SaveBlocked reason={blocked} />
          <Button size="lg" onClick={onClose}>{m.common.cancel}</Button>
          <Button size="lg" variant="primary" disabled={!!blocked} loading={saving} onClick={() => void save()}>
            {m.common.save}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {!provider && (
          <div role="radiogroup" aria-label={t.choose} className="flex flex-col gap-2">
            <span className="text-ui font-medium text-fg">{t.choose}</span>
            <div className="flex flex-wrap gap-2">
              {presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={preset === p.id}
                  onClick={() => choose(p.id)}
                  className={cn(
                    'h-8 rounded-lg px-3.5 text-ui font-semibold transition-colors duration-100 ease-standard focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none',
                    preset === p.id ? 'bg-ink text-ink-fg' : 'bg-selected text-fg-muted hover:text-fg',
                  )}
                >
                  {t.presets[p.id]}
                </button>
              ))}
            </div>
          </div>
        )}
        {(provider || preset) && (
          <>
            <Field label={t.apiKey} hint={custom ? t.apiKeyHint : t.apiKeyFrom(t.presets[preset!])}>
              <div className="flex items-center gap-2">
                <Input
                  value={apiKey}
                  autoFocus={!custom}
                  type={showKey ? 'text' : 'password'}
                  autoComplete="off"
                  spellCheck={false}
                  className="font-mono text-small"
                  placeholder={placeholders[type].apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                />
                <IconButton label={showKey ? t.hideKey : t.showKey} size="sm" onClick={() => setShowKey(!showKey)}>
                  {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                </IconButton>
              </div>
            </Field>
            {custom ? (
              <ConnectionFields
                name={name}
                setName={setName}
                nameProblem={trimmed ? nameError : undefined}
                nameHint={renamed ? t.renamedIds(trimmed, m.settings.models.renamed) : t.nameHint}
                type={type}
                setType={setType}
                baseUrl={baseUrl}
                setBaseUrl={setBaseUrl}
                focusName={!provider}
              />
            ) : (
              <Details summary={<span className="text-small text-fg-muted">{t.advanced}</span>}>
                <div className="mt-3 flex flex-col gap-4">
                  <ConnectionFields
                    name={name}
                    setName={setName}
                    nameProblem={trimmed ? nameError : undefined}
                    nameHint={t.nameHint}
                    type={type}
                    setType={setType}
                    baseUrl={baseUrl}
                    setBaseUrl={setBaseUrl}
                    focusName={false}
                  />
                </div>
              </Details>
            )}
          </>
        )}
        {/* What models there are is asked of the service once the key is in. */}
        {!provider && (!preset || (!custom && !apiKey.trim())) ? null : offered.length > 0 ? (
          <ModelPicker title={provider ? t.addModels : t.models} models={offered} picked={picked} onPick={setPicked} />
        ) : provider ? (
          list.status !== 'idle' && (
            <>
              <div className="pt-2 text-ui font-medium text-fg">{t.addModels}</div>
              <ListStatus list={list} retry={retry} existing />
            </>
          )
        ) : (
          <>
            <div className="pt-2 text-ui font-medium text-fg">{t.firstModel}</div>
            <ListStatus list={list} retry={retry} existing={false} />
            {first.form}
          </>
        )}
      </div>
    </Dialog>
  )
}

/** The providers a person most likely has a key for, with where their API
 * answers (an empty address is the API's own). Other shows every field. */
type PresetId = 'deepseek' | 'qwen' | 'kimi' | 'zhipu' | 'openai' | 'anthropic' | 'gemini' | 'other'
const presets: { id: PresetId; type?: ApiType; baseUrl?: string }[] = [
  { id: 'deepseek', type: 'openai', baseUrl: 'https://api.deepseek.com' },
  { id: 'qwen', type: 'openai', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1' },
  { id: 'kimi', type: 'openai', baseUrl: 'https://api.moonshot.cn/v1' },
  { id: 'zhipu', type: 'openai', baseUrl: 'https://open.bigmodel.cn/api/paas/v4' },
  { id: 'openai', type: 'openai', baseUrl: 'https://api.openai.com/v1' },
  { id: 'anthropic', type: 'anthropic', baseUrl: '' },
  { id: 'gemini', type: 'gemini', baseUrl: '' },
  { id: 'other' },
]

/** The provider's name, API and address: in the open for one typed in by
 * hand or saved before, under Advanced for a preset. */
function ConnectionFields({
  name,
  setName,
  nameProblem,
  nameHint,
  type,
  setType,
  baseUrl,
  setBaseUrl,
  focusName,
}: {
  name: string
  setName(name: string): void
  nameProblem: string | undefined
  nameHint: string
  type: ApiType
  setType(type: ApiType): void
  baseUrl: string
  setBaseUrl(url: string): void
  focusName: boolean
}) {
  const m = useT()
  const t = m.settings.models.provider
  return (
    <>
      <Field label={t.name} error={nameProblem} hint={nameHint}>
        <Input value={name} autoFocus={focusName} spellCheck={false} placeholder={t.namePlaceholder} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label={t.type} hint={m.settings.models.types[type].hint}>
        <Select className="max-w-60" value={type} onChange={(e) => setType(e.target.value as ApiType)}>
          {apiTypes.map((a) => (
            <option key={a} value={a}>
              {m.settings.models.types[a].label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t.baseUrl} hint={t.baseUrlHint}>
        <Input value={baseUrl} spellCheck={false} className="font-mono text-small" placeholder={placeholders[type].baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
      </Field>
    </>
  )
}

const placeholders: Record<ApiType, { baseUrl: string; apiKey: string }> = {
  openai: { baseUrl: 'https://api.deepseek.com', apiKey: 'sk-...' },
  anthropic: { baseUrl: 'https://api.anthropic.com', apiKey: 'sk-ant-...' },
  gemini: { baseUrl: 'https://generativelanguage.googleapis.com', apiKey: 'AIza...' },
}

/** Why there is no list to choose from, while there is none. existing is
 * for a provider already saved, which needs no model typed in. */
function ListStatus({ list, retry, existing }: { list: ModelListState; retry(): void; existing: boolean }) {
  const t = useT().settings.models.provider
  if (list.status === 'idle') return null
  if (list.status === 'loading') {
    return (
      <div className="flex items-center gap-2 text-small text-fg-subtle">
        <Spinner size={14} />
        {t.listing}
      </div>
    )
  }
  if (list.status === 'listed') return <div className="text-small text-fg-subtle">{existing && list.models.length ? t.allAdded : t.noneListed}</div>
  return (
    <div className="flex items-start gap-3 text-small">
      <span className="selectable min-w-0 flex-1 text-fg-muted">
        {t.listFailed(list.error)} {!existing && t.byHand}
      </span>
      <Button size="sm" icon={<RotateCw size={14} />} onClick={retry}>
        {t.retry}
      </Button>
    </div>
  )
}

/** Checked models by name, with their limits as typed. */
type Picked = Record<string, TypedLimits>


/** The listed models to add, as checkboxes; long lists can be filtered. A
 * checked model takes its limits, filled in from the list when the API says
 * them. */
function ModelPicker({ title, models, picked, onPick }: { title: string; models: ListedModel[]; picked: Picked; onPick(picked: Picked): void }) {
  const names = models.map((m) => m.name)
  const m = useT().settings.models
  const t = m.provider
  const [filter, setFilter] = useState('')
  const query = filter.trim().toLowerCase()
  const shown = query ? names.filter((n) => n.toLowerCase().includes(query)) : names
  const chosen = names.filter((n) => picked[n])
  const allShown = shown.length > 0 && shown.every((n) => picked[n])
  const check = (list: string[], on: boolean) => {
    const next = { ...picked }
    for (const n of list) {
      if (!on) delete next[n]
      else {
        const listed = models.find((m) => m.name === n)?.limits
        next[n] ??= { context: typedLimit(listed?.context), input: typedLimit(listed?.input), output: typedLimit(listed?.output) }
      }
    }
    onPick(next)
  }
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <div className="flex items-center gap-2">
        <span className="text-small font-medium text-fg">{title}</span>
        <span className="flex-1 text-small text-fg-subtle">{t.selected(chosen.length, names.length)}</span>
        <Button size="sm" variant="ghost" disabled={shown.length === 0} onClick={() => check(shown, !allShown)}>
          {allShown ? t.clear : t.selectAll}
        </Button>
      </div>
      {names.length > 8 && <Input value={filter} spellCheck={false} placeholder={t.filter} onChange={(e) => setFilter(e.target.value)} />}
      <ul className="flex max-h-72 flex-col overflow-y-auto rounded-xl bg-surface py-1">
        {shown.map((n) => {
          const limits = picked[n]
          const problem = limits && !limitsOf(limits) ? m.model.limitsError : undefined
          return (
            <li key={n} className="flex flex-col gap-1.5 px-3 py-1">
              <Checkbox checked={!!limits} onChange={(on) => check([n], on)}>
                <span className="selectable truncate font-mono text-small">{n}</span>
              </Checkbox>
              {limits && (
                <div className="flex flex-col gap-1 pb-1 pl-5.5">
                  <LimitInputs model={n} limits={limits} onChange={(next) => onPick({ ...picked, [n]: next })} />
                  {problem && <span className="text-small text-danger">{problem}</span>}
                </div>
              )}
            </li>
          )
        })}
        {shown.length === 0 && <li className="px-3 py-1 text-small text-fg-subtle">{t.noMatch}</li>}
      </ul>
      <span className="text-small text-fg-subtle">{t.pickedHint}</span>
    </div>
  )
}
