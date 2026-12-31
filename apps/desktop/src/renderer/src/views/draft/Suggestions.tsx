// Things to start with, under the greeting of a new conversation, so the box
// is not the only way in (PRODUCT.md principle 0). Each comes from what the
// person really has: the folder they chose, a skill they installed, the
// projects the Super Agent hands work to, and what Ollupi itself does unasked
// (scheduled tasks, the browser, memory). A card writes its words into the
// empty box to be finished or changed; nothing is sent. They show only while
// the box is empty.

import { Bookmark, CalendarClock, FileText, FolderOpen, Globe, Puzzle, Waypoints, type LucideIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { addDraftFiles, suggestDraft, useDraft } from '../../domains/drafts'
import { mainSkills, useSkills } from '../../domains/skills'
import { activeWorkspaces, useWorkspaces } from '../../domains/workspaces'
import { useT } from '../../i18n'
import { workspaceCaption, workspaceSource } from '../../i18n/format'
import { cn } from '@ollupi/ui'

interface Suggestion {
  key: string
  icon: LucideIcon
  source: string
  area?: string
  /** The task shown in the list. */
  text: string
  /** What it writes into the box. */
  start: string
}

/** A skill's description up to its first sentence: the rest is for the agent. */
const firstSentence = (s: string) => s.split(/(?<=[。.!！?？])\s*|\n/)[0]?.trim() ?? s

export function Suggestions({ draftKey, workspace, hub }: { draftKey: string; workspace: { id: string; name: string } | undefined; hub?: boolean }) {
  const m = useT()
  const t = m.conversation.draft.suggest
  const draft = useDraft(draftKey)
  const file = useRef<HTMLInputElement>(null)
  // Pick one of the main agent’s skills for this visit.
  const [pick] = useState(Math.random)
  const usable = mainSkills(useSkills((x) => x.list) ?? [])
  const skill = usable[Math.floor(pick * usable.length)]
  // The Super Agent's own work is handing things to the projects, so its
  // cards name the projects it really has.
  const list = useWorkspaces((s) => s.list)
  const projects = activeWorkspaces(list).filter((w) => w.kind === 'project').slice(0, 2)

  // Keep the composer stationary when typing hides the suggestions.
  const hidden = !!draft.text.trim() || draft.attachments.length > 0
  const cards: Suggestion[] = hub
    ? [
        { key: 'hub', icon: Waypoints, source: t.hubSource, text: t.hub, start: t.hubStart },
        ...projects.map((w): Suggestion => ({
          key: `project-${w.id}`,
          source: workspaceSource(m, w),
          icon: FolderOpen,
          text: t.project(w.name),
          start: t.projectStart(workspaceCaption(m, w)),
        })),
        { key: 'memory', icon: Bookmark, source: t.memorySource, text: t.memory, start: t.memoryStart },
      ].slice(0, 4)
    : [
        workspace
          ? { key: 'folder', icon: FolderOpen, source: workspace.name, text: t.folder, start: t.folderStart(workspace.name) }
          : { key: 'file', icon: FileText, source: t.fileSource, text: t.file, start: t.fileStart },
        ...(skill ? [{ key: 'skill', icon: Puzzle, source: t.skillSource(skill.name), text: firstSentence(skill.description), start: t.skillStart(skill.name) }] : []),
        { key: 'cron', icon: CalendarClock, source: t.cronSource, text: t.cron, start: t.cron },
        { key: 'browser', icon: Globe, source: t.browserSource, text: t.browser, start: t.browserStart },
        { key: 'memory', icon: Bookmark, source: t.memorySource, text: t.memory, start: t.memoryStart },
      ].slice(0, 4)

  return (
    <ul
      aria-label={t.label}
      inert={hidden}
      className={cn('mx-auto flex w-full max-w-thread flex-wrap items-center justify-center gap-2 px-6', hidden && 'invisible')}
    >
      {cards.map((c, i) => (
        <li key={c.key} className={cn('min-w-0 max-w-full', i >= 2 && 'hidden @3xl/draft:block')}>
          <button
            type="button"
            title={`${c.source} · ${c.text}`}
            onClick={() => c.key === 'file' ? file.current?.click() : suggestDraft(draftKey, c.start)}
            className="group flex max-w-full cursor-pointer items-center gap-2 rounded-full bg-surface px-3.5 py-2 text-left transition-colors hover:bg-hover focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
          >
            <c.icon size={14} className="shrink-0 text-fg-muted" aria-hidden />
            <span className="truncate text-ui font-medium text-fg">{c.text}</span>
          </button>
          {c.key === 'file' && (
            <input
              ref={file}
              type="file"
              hidden
              onChange={(e) => {
                const files = e.currentTarget.files
                if (!files?.length) return
                addDraftFiles(draftKey, files)
                suggestDraft(draftKey, c.start)
                e.currentTarget.value = ''
              }}
            />
          )}
        </li>
      ))}
    </ul>
  )
}
