import { Button, Dialog, Field, Input, Select, Switch } from '@ollupi/ui'
import { useEffect, useId, useState } from 'react'
import { type ApiType, type ListedModel } from '../../../../shared/ipc'
import { apiTypeOf, count, DEFAULT_CONTEXT, imagesByDefault, limitsOf, modelId, type ModelFields, type Provider, type ProviderModel, type TypedLimits } from '../../domains/providers'
import { useModelList } from '../../domains/modelList'
import { useT } from '../../i18n'

export function SaveBlocked({ reason }: { reason: string | undefined }) {
  return reason ? <span className="mr-auto min-w-0 self-center text-small text-fg-muted">{reason}</span> : null
}

const limitParts = ['context', 'input', 'output'] as const

/** A limit as a form holds it, empty when it is not known. */
export const typedLimit = (n: number | undefined) => (n ? String(n) : '')

/** A model's limits as inputs, each named: filled in, a number alone would
 * not say which it is. */
export function LimitInputs({ model, limits, onChange }: { model: string; limits: TypedLimits; onChange(limits: TypedLimits): void }) {
  const t = useT().settings.models.model
  const placeholders = { context: String(DEFAULT_CONTEXT), input: t.inputPlaceholder, output: t.inputPlaceholder }
  return (
    <div className="flex gap-3">
      {limitParts.map((part) => (
        <label key={part} className="flex min-w-0 flex-1 flex-col gap-1 text-small text-fg-subtle">
          <span>{t[part]}</span>
          <Input
            value={limits[part]}
            inputMode="numeric"
            placeholder={placeholders[part]}
            aria-label={`${model} ${t[part]}`}
            onChange={(e) => onChange({ ...limits, [part]: e.target.value })}
          />
        </label>
      ))}
    </div>
  )
}
const DEFAULT = ''

/** The fields of one model, for a model dialog and a new provider's first
 * model: the form, its value, and whether it can be saved. */
export function useModelForm(provider: string, type: ApiType, model: ProviderModel | undefined, taken: string[], listed: ListedModel[] = []) {
  const m = useT()
  const t = m.settings.models.model
  const [name, setName] = useState(model?.name ?? '')
  const [calls, setCalls] = useState(model?.calls ? String(model.calls) : '')
  const [thinking, setThinking] = useState(model?.thinking == null ? DEFAULT : String(model.thinking))
  // Until chosen, a new model takes images as its API's models do, even
  // when the provider's type changes.
  const [imagesChosen, setImages] = useState<boolean>()
  const images = imagesChosen ?? (model ? !!model.images : imagesByDefault(type))
  const [typed, setTyped] = useState<TypedLimits>({
    context: typedLimit(model?.limits.context),
    input: typedLimit(model?.limits.input),
    output: typedLimit(model?.limits.output),
  })

  const trimmed = name.trim()
  // What the API says fills what a saved model leaves empty, and replaces a
  // new model's, which may be another listed model's.
  const listedLimits = listed.find((l) => l.name === trimmed)?.limits
  useEffect(() => {
    if (!listedLimits) return
    const fill = (value: string, n: number | undefined) => (model && value) || typedLimit(n)
    setTyped((v) => ({
      context: fill(v.context, listedLimits.context),
      input: fill(v.input, listedLimits.input),
      // Keep a saved automatic budget automatic when refreshing the list.
      output: model ? v.output : typedLimit(listedLimits.output),
    }))
  }, [listedLimits, model])
  const nameError = !trimmed ? t.required : taken.includes(trimmed) ? t.taken(provider) : undefined
  const callsError = calls.trim() && !count(calls) ? t.callsError : undefined
  // ollupi fits a conversation in the model's window with them.
  const limits = limitsOf(typed)
  const limitsError = limits ? undefined : t.limitsError
  const renamed = model && trimmed !== model.name
  const suggestions = useId()

  const fields: ModelFields = {
    name: trimmed,
    calls: count(calls),
    thinking: thinking === DEFAULT ? undefined : thinking === 'true',
    images,
    limits: limits ?? { context: 0, output: 0 },
  }
  const form = (
    <>
      <Field
        label={t.name}
        error={trimmed && nameError}
        hint={renamed ? t.renamedId(modelId(provider, trimmed), m.settings.models.renamed) : t.nameHint}
      >
        <Input
          value={name}
          spellCheck={false}
          className="font-mono text-small"
          placeholder="deepseek-flash"
          list={listed.length ? suggestions : undefined}
          onChange={(e) => setName(e.target.value)}
        />
        {listed.length > 0 && (
          <datalist id={suggestions}>
            {listed.map((l) => (
              <option key={l.name} value={l.name} />
            ))}
          </datalist>
        )}
      </Field>
      <Field label={t.calls} error={callsError} hint={t.callsHint}>
        <Input value={calls} inputMode="numeric" className="max-w-32" placeholder={t.callsPlaceholder} onChange={(e) => setCalls(e.target.value)} />
      </Field>
      <Field label={t.thinking} hint={t.thinkingHint}>
        <Select className="max-w-48" value={thinking} onChange={(e) => setThinking(e.target.value)}>
          <option value={DEFAULT}>{t.thinkingDefault}</option>
          <option value="true">{t.on}</option>
          <option value="false">{t.off}</option>
        </Select>
      </Field>
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <div className="text-ui font-medium text-fg">{t.images}</div>
          <div className="mt-0.5 text-small text-fg-muted">{t.imagesHint}</div>
        </div>
        <Switch label={t.images} checked={images} onChange={setImages} />
      </div>
      <Field label={t.limits} error={limitsError} hint={t.limitsHint}>
        <LimitInputs model={trimmed} limits={typed} onChange={setTyped} />
      </Field>
    </>
  )
  const p = m.settings.models.provider
  const problem = nameError
    ? p.blockedField(t.name, nameError)
    : callsError
      ? p.blockedField(t.calls, callsError)
      : limitsError && p.blockedField(t.limits, limitsError)
  return { form, fields, problem }
}

export function ModelDialog({
  provider: p,
  model,
  taken,
  onClose,
  onSave,
}: {
  provider: Provider
  model: ProviderModel | undefined
  /** The provider's other model names; names are unique per provider. */
  taken: string[]
  onClose(): void
  onSave(fields: ModelFields): Promise<void>
}) {
  const m = useT()
  // The name can be picked from what the API lists and the provider does not serve.
  const { list } = useModelList(apiTypeOf(p), p.baseUrl ?? '', p.apiKey ?? '')
  const listed = list.status === 'listed' ? list.models.filter((m) => !taken.includes(m.name)) : []
  const provider = p.id
  const { form, fields, problem } = useModelForm(provider, apiTypeOf(p), model, taken, listed)
  const [saving, setSaving] = useState(false)
  const save = async () => {
    setSaving(true)
    await onSave(fields)
    setSaving(false)
  }
  return (
    <Dialog
      title={model ? m.settings.models.model.editTitle(modelId(provider, model.name)) : m.settings.models.model.addTitle(provider)}
      closeLabel={m.common.close}
      onClose={onClose}
      footer={
        <>
          <SaveBlocked reason={problem} />
          <Button size="lg" onClick={onClose}>{m.common.cancel}</Button>
          <Button size="lg" variant="primary" disabled={!!problem} loading={saving} onClick={() => void save()}>
            {m.common.save}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">{form}</div>
    </Dialog>
  )
}
