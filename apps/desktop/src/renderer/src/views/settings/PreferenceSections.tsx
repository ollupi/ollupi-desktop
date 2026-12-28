import { cn, Switch } from '@ollupi/ui'
import { ArrowUp, Check, CircleCheck, CircleX, MessageCircleQuestion, Monitor, Moon, ShieldCheck, Sun } from 'lucide-react'
import { useId, useSyncExternalStore, type KeyboardEvent } from 'react'
import { colorSchemes } from '../../../../shared/ipc'
import { setColorScheme, setTheme, themes, useAppearance, type Theme } from '../../domains/appearance'
import { noticeKinds, setNotification, useNotificationPrefs } from '../../domains/notifications'
import { setLanguage, useLocale, useT, type LanguagePreference } from '../../i18n'
import { locales, systemLocale } from '../../i18n/locale'

export function Appearance() {
  const { scheme, theme } = useAppearance()
  const t = useT().common.appearance
  const schemeId = useId()
  const themeId = useId()
  return (
    <div className="@container/prefs flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="text-ui font-medium">{t.scheme}</span>
          {scheme === 'system' && (
            <span className="text-small text-fg-muted">
              <span className="dark:hidden">{t.current.light}</span>
              <span className="hidden dark:inline">{t.current.dark}</span>
            </span>
          )}
        </div>
        <div role="radiogroup" aria-label={t.scheme} className="flex flex-wrap gap-1 rounded-xl bg-surface p-1">
          {colorSchemes.map((s) => {
            const Icon = s === 'system' ? Monitor : s === 'light' ? Sun : Moon
            return (
              <label key={s} className={cn(
                'relative flex min-h-8 cursor-pointer items-center gap-2 rounded-lg px-3 text-ui font-medium has-focus-visible:ring-3 has-focus-visible:ring-focus',
                scheme === s ? 'bg-raised text-ink shadow-sm' : 'text-fg-muted hover:text-fg',
              )}>
                <input type="radio" name={schemeId} className="sr-only" value={s} checked={scheme === s} onChange={() => setColorScheme(s)} />
                <Icon size={16} aria-hidden />{t.schemes[s]}
              </label>
            )
          })}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span id={themeId} className="text-ui font-medium">{t.theme}</span>
        <div role="radiogroup" aria-labelledby={themeId} onKeyDown={navigateThemes}
          className="grid grid-cols-3 gap-x-3 gap-y-4 @2xl/prefs:grid-cols-5">
          {themes.map((k) => (
            <button
              key={k} type="button" role="radio" aria-checked={theme === k}
              tabIndex={theme === k ? 0 : -1} onClick={() => setTheme(k)}
              className="group/theme flex min-w-0 scroll-my-4 flex-col gap-2 rounded-xl text-left focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
            >
              <span className={cn('w-full rounded-xl p-1',
                theme === k ? 'ring-2 ring-ink' : 'ring-1 ring-line group-hover/theme:ring-line-strong')}>
                <ThemePreview theme={k} />
              </span>
              <span className="flex w-full flex-col px-1">
                <span className="flex items-start justify-between gap-1 text-ui font-semibold text-fg">
                  {t.themes[k].name}
                  <Check size={16} className={cn('mt-0.5 shrink-0 text-ink', theme !== k && 'invisible')} aria-hidden />
                </span>
                <span className="text-small text-fg-muted">{t.themes[k].description}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Read the actual row layout. The grid can reflow when the sidebar or font size changes. */
function navigateThemes(event: KeyboardEvent<HTMLDivElement>) {
  const current = event.target
  if (!(current instanceof HTMLButtonElement)) return
  const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')]
  let next: HTMLButtonElement | undefined
  switch (event.key) {
    case 'Home':
      next = items[0]
      break
    case 'End':
      next = items.at(-1)
      break
    case 'ArrowRight':
    case 'ArrowLeft':
    case 'ArrowDown':
    case 'ArrowUp': {
      const vertical = event.key === 'ArrowDown' || event.key === 'ArrowUp'
      const singleRow = items[0]?.offsetTop === items.at(-1)?.offsetTop
      const choices = vertical && !singleRow ? items.filter((item) => item.offsetLeft === current.offsetLeft) : items
      const step = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1
      next = choices[(choices.indexOf(current) + step + choices.length) % choices.length]
      break
    }
    default:
      return
  }
  event.preventDefault()
  if (!next || next === current) return
  next.focus()
  next.click()
}

/** Each miniature uses its own palette, including workspace and send colors. */
function ThemePreview({ theme }: { theme: Theme }) {
  return (
    <span data-theme={theme} aria-hidden className="ground-wash flex h-20 w-full gap-1 rounded-lg bg-ground p-1 @2xl/prefs:h-24">
      <span className="flex w-1/4 flex-col gap-1 py-1">
        <span className="mb-1 h-1 w-2/3 rounded-full bg-ink" />
        {['bg-area-1', 'bg-area-2', 'bg-area-3'].map((color) => (
          <span key={color} className={cn('flex flex-1 items-center rounded-sm px-1', color)}>
            <span className="h-0.5 w-2/3 rounded-full bg-fg/30" />
          </span>
        ))}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1 rounded-md bg-canvas p-2">
        <span className="flex h-3 w-3/5 items-center self-end rounded-md bg-surface px-1">
          <span className="h-0.5 w-full rounded-full bg-fg/30" />
        </span>
        <span className="mt-1 h-1 w-4/5 rounded-full bg-fg-muted" />
        <span className="h-1 w-1/2 rounded-full bg-fg-subtle" />
        <span className="mt-auto flex h-4 items-center justify-end rounded-md bg-surface px-1">
          <ArrowUp size={12} className="rounded-full bg-send text-send-fg" />
        </span>
      </span>
    </span>
  )
}

function subscribeLanguage(refresh: () => void) {
  window.addEventListener('languagechange', refresh)
  return () => window.removeEventListener('languagechange', refresh)
}

export function Language() {
  const m = useT()
  const t = m.common.language
  const preference = useLocale((s) => s.preference)
  // The system option also shows its destination when a fixed language is active.
  const system = useSyncExternalStore(subscribeLanguage, systemLocale)
  const name = useId()
  const options: LanguagePreference[] = ['system', ...locales]
  return (
    <div role="radiogroup" aria-label={m.settings.screen.sections.language.label}
      className="management-card flex flex-wrap gap-1 p-1">
      {options.map((value) => (
        <label key={value} className={cn(
          'relative flex min-h-10 flex-auto cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-ui font-medium has-focus-visible:ring-3 has-focus-visible:ring-focus',
          preference === value ? 'bg-selected text-ink' : 'text-fg-muted hover:bg-hover hover:text-fg',
        )}>
          <input name={name} type="radio" className="sr-only" checked={preference === value} value={value} onChange={() => setLanguage(value)} />
          {value === 'system' && <Monitor size={16} aria-hidden />}
          <span lang={value === 'system' ? undefined : value}>{value === 'system' ? t.system(t.names[system]) : t.names[value]}</span>
          <Check size={14} className={cn(preference !== value && 'invisible')} aria-hidden />
        </label>
      ))}
    </div>
  )
}

const noticeIcons = { approval: ShieldCheck, question: MessageCircleQuestion, completed: CircleCheck, failed: CircleX }

export function Notifications() {
  const t = useT().notifications.settings
  const prefs = useNotificationPrefs()
  const enabled = noticeKinds.filter((kind) => prefs[kind]).length
  const groups = [
    { id: 'waiting', kinds: ['approval', 'question'] },
    { id: 'results', kinds: ['completed', 'failed'] },
  ] as const
  return (
    <div className="@container management-card motion-reduce:[&_*]:transition-none">
      <div className="grid divide-y divide-line @md:grid-cols-2 @md:divide-x @md:divide-y-0">
        {groups.map(({ id, kinds }) => (
          <div key={id} className="min-w-0 px-4 pt-3 pb-2" role="group" aria-label={t[id]}>
            <h3 className="mb-1 text-small font-medium text-fg-muted">{t[id]}</h3>
            {kinds.map((kind) => {
              const Icon = noticeIcons[kind]
              return (
                <label key={kind} className="-mx-2 flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 py-2 hover:bg-hover">
                  <Icon size={16} className="shrink-0 text-fg-muted" aria-hidden />
                  <span className="min-w-0 flex-1 text-ui">{t.kinds[kind]}</span>
                  <Switch label={t.kinds[kind]} checked={prefs[kind]} onChange={(on) => setNotification(kind, on)} />
                </label>
              )
            })}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-line px-4 py-3 text-small text-fg-muted">
        <span className="min-w-40 flex-1">{t.dock}</span>
        <span role="status" className="font-medium text-fg tabular-nums">{t.enabled(enabled, noticeKinds.length)}</span>
      </div>
    </div>
  )
}
