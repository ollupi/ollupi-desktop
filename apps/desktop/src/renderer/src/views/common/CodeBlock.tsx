import { Block, IconButton } from '@ollupi/ui'
import { Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createHighlighterCore, type HighlighterCore, type ShikiTransformer } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'
import { bundledLanguages } from 'shiki/langs'
import { bundledThemes } from 'shiki/themes'
import { useIsCodeFenceIncomplete } from 'streamdown'
import { run } from '../../gateway/run'
import { useT } from '../../i18n'
import { useNearViewport } from './useNearViewport'

export function CodeBlock({ code, label }: { code: string; label?: string }) {
  // A fence still being written is drawn as it is: highlighting it at every
  // token would repeat the work for each one. A finished block waits until
  // it comes near the viewport, since a conversation mounts all of its
  // messages, on screen or not.
  const streaming = useIsCodeFenceIncomplete()
  const { ref, near } = useNearViewport<HTMLDivElement>()
  const html = useHighlighted(near && !streaming ? code : undefined, label)
  return (
    <div ref={ref} className="group relative">
      <Block className="rounded-2xl p-4">
        {html ? (
          // Scrolled across the block's padding, so a shaded line reaches its edges.
          <div className="selectable -mx-3 overflow-x-auto px-3 font-mono text-ui" dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <pre className="selectable overflow-x-auto font-mono text-ui">
            <code>{code}</code>
          </pre>
        )}
      </Block>
      <div className="absolute top-2.5 right-2.5 flex items-center gap-1 rounded-full bg-canvas/90 px-2 py-0.5 opacity-0 shadow-xs transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100">
        {label && <span className="pl-1 font-mono text-caption text-fg-subtle">{label}</span>}
        <CopyButton text={code} />
      </div>
    </div>
  )
}

const themes = { light: 'github-light', dark: 'github-dark' } as const

let highlighter: Promise<HighlighterCore> | undefined

/** One highlighter for the app, with both themes; each language is loaded
 * the first time a block uses it. */
async function highlight(code: string, language: string): Promise<string | undefined> {
  highlighter ??= createHighlighterCore({
    themes: [bundledThemes[themes.light](), bundledThemes[themes.dark]()],
    langs: [],
    engine: createJavaScriptRegexEngine(),
  })
  const h = await highlighter
  const load = (bundledLanguages as Record<string, (typeof bundledLanguages)[keyof typeof bundledLanguages] | undefined>)[language]
  if (!load) return undefined
  if (!h.getLoadedLanguages().includes(language)) await h.loadLanguage(load())
  return h.codeToHtml(code, { lang: language, themes, defaultColor: false, transformers: language === 'diff' ? [diffLines] : [] })
}

/** In a diff, a line starting + was added and one starting - removed. */
const diffLines: ShikiTransformer = {
  pre(node) {
    this.addClassToHast(node, 'diff')
  },
  line(node, line) {
    const first = this.source.split('\n')[line - 1]?.[0]
    if (first === '+') this.addClassToHast(node, 'added')
    if (first === '-') this.addClassToHast(node, 'removed')
  },
}

/** Shiki's HTML for the code, once it has loaded the language; undefined
 * before then, for a language it does not know, and for a block that is
 * not to be drawn yet (still streaming, or off screen). Its output escapes
 * the code, so it is safe to insert. */
function useHighlighted(code: string | undefined, language: string | undefined): string | undefined {
  const [html, setHtml] = useState<string>()
  useEffect(() => {
    if (!code || !language) return setHtml(undefined)
    let current = true
    highlight(code, language)
      .then((h) => current && setHtml(h))
      .catch(() => current && setHtml(undefined))
    return () => {
      current = false
    }
  }, [code, language])
  return html
}

/** label names what is copied; it reads "Copy" by default. */
export function CopyButton({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  const m = useT()
  return (
    <IconButton
      label={copied ? m.conversation.markdown.copied : (label ?? m.conversation.markdown.copy)}
      size="sm"
      onClick={() =>
        void run((e) => e.copy, async () => {
          await navigator.clipboard.writeText(text)
          setCopied(true)
          setTimeout(() => setCopied(false), 1200)
        })
      }
    >
      {copied ? <Check size={14} className="animate-pop motion-reduce:animate-none" /> : <Copy size={14} />}
    </IconButton>
  )
}
