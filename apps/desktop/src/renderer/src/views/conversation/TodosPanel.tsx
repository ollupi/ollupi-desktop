// The Super Agent's todos beside its conversations, kept by ollupi
// (domains/todos) and drawn as a list: those a conversation is working on
// first, then the ones nobody has taken yet, each with its project, where
// its conversation stands and a way into it, and the parts it was broken
// into under it; under them the archive, a month at a time. A todo is changed here: its checkbox ends it, and a row's
// actions drop it, put it back or hand it to another conversation. What a
// todo came to (its result) is the Super Agent's to write when it checks
// the work.

import { needsUser } from '@ollupi/core'
import type { TodoRow } from '@ollupi/protocol'
import { cn, EmptyState, IconButton, ListSkeleton, Picker, type PickerOption } from '@ollupi/ui'
import { ArrowUpRight, Circle, CircleCheck, CircleDot, CircleX, ListFilter, ListTodo, MessagesSquare, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { openThread } from '../../domains/conversation'
import { useThreadRow, useThreads } from '../../domains/threads'
import { assignTodo, completeTodo, dropTodo, ended, nest, reopenTodo, type TodoNode, useTodos } from '../../domains/todos'
import { useWorkspace, useWorkspaces } from '../../domains/workspaces'
import { useConnection } from '../../gateway/connection'
import { useLocale, useT } from '../../i18n'
import { threadTitle, workspaceName } from '../../i18n/format'
import { ThreadIndicator } from '../common/ThreadIndicator'
import { useAreaClass } from '../common/useAreaClass'
import { SidePanel } from './SidePanel'

export function TodosPanel() {
  const t = useT().conversation.todos
  const list = useTodos((s) => s.list)
  const error = useTodos((s) => s.error)
  const online = useConnection((s) => s.gateway === 'connected')
  const [onlyWaiting, setOnlyWaiting] = useState(false)
  const threads = useThreads((s) => s.list)
  const more = useTodos((s) => s.more)
  // Handed out or only pointed at a conversation: either way a conversation
  // is where it is worked on, so it is no longer unassigned.
  const open = (list ?? []).filter((todo) => todo.status === 'open' && !todo.threadId)
  const handed = (list ?? []).filter((todo) => todo.status === 'handed' || (todo.status === 'open' && !!todo.threadId))
  const finished = (list ?? []).filter(ended)

  const waitingIds = useMemo(() => new Set(threads.filter((row) => needsUser(row.status)).map((row) => row.id)), [threads])
  const waiting = handed.filter((todo) => todo.threadId && waitingIds.has(todo.threadId))
  const filtering = onlyWaiting && waiting.length > 0
  // Once the last request is answered, later requests should not reapply the filter.
  useEffect(() => {
    if (!waiting.length) setOnlyWaiting(false)
  }, [waiting.length])

  return (
    <SidePanel
      panel="todos"
      title={t.title}
      closeLabel={t.close}
      actions={waiting.length > 0 && !error && (
        <button
          type="button"
          aria-pressed={filtering}
          onClick={() => setOnlyWaiting(!filtering)}
          className={cn(
            'flex h-7 items-center gap-1 rounded-lg px-2 text-small font-medium tabular-nums hover:bg-hover focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none',
            filtering ? 'bg-ink text-ink-fg hover:bg-ink' : 'text-fg-muted',
          )}
        >
          <ListFilter size={14} aria-hidden />
          {filtering ? t.showAll : t.waiting(waiting.length)}
        </button>
      )}
    >
      <div className="flex flex-col gap-5">
        {!online && <p role="status" className="px-1 text-small text-fg-muted">{t.offline}</p>}
        {error ? (
          // A list that could not be read says why, rather than looking empty.
          <p className="px-1 text-small text-danger [overflow-wrap:anywhere]">{t.loadFailed(error)}</p>
        ) : list === undefined ? (
          // Read beside the window: the shape of what is coming.
          online && <ListSkeleton rows={3} row="h-14 rounded-xl" />
        ) : list.length === 0 ? (
          <EmptyState size="panel" icon={<ListTodo size={20} />} title={t.emptyTitle}>
            {t.empty}
          </EmptyState>
        ) : (
          <>
            {filtering ? (
              <Group title={t.needsYou} todos={waiting} />
            ) : (
              <>
                <Group title={t.inProgress} todos={handed} />
                <Group title={t.unassigned} todos={open} />
              </>
            )}
            {more && <p className="px-1 text-small text-fg-subtle">{t.moreShown}</p>}
          </>
        )}
        {!error && !filtering && <Archive todos={finished} />}
      </div>
    </SidePanel>
  )
}

/** Todos under a heading that counts them, as one block of rows, each part
 * under the todo it belongs to. */
function Group({ title, todos }: { title?: string; todos: TodoRow[] }) {
  const tree = useMemo(() => nest(todos), [todos])
  if (todos.length === 0) return null
  return (
    <section className="flex flex-col gap-2">
      {title && (
        // The count sits beside the name it counts: across a wide panel, a
        // count at the far edge reads as a number about something else.
        <h3 className="flex items-baseline gap-2 px-1 text-small font-semibold text-fg-muted">
          <span>{title}</span>
          <span className="tabular-nums">{todos.length}</span>
        </h3>
      )}
      <ul className="flex flex-col divide-y divide-canvas rounded-2xl bg-surface">
        {tree.map((node) => (
          <TodoItem key={node.todo.id} node={node} />
        ))}
      </ul>
    </section>
  )
}

/** Keep actions in their own space so focusing a row never hides the title.
 * Project and thread share a line. Notes and outcomes get the full width. */
function TodoItem({ node: { todo, children }, nested }: { node: TodoNode; nested?: boolean }) {
  const t = useT().conversation.todos
  const online = useConnection((s) => s.gateway === 'connected')
  const finished = ended(todo)
  const parent = useTodos((s) => (todo.parentId && !nested ? s.list?.find((p) => p.id === todo.parentId) : undefined))
  const dropped = todo.status === 'dropped'
  const action = finished ? t.reopen : t.done
  const Icon = dropped ? CircleX : finished ? CircleCheck : todo.status === 'handed' ? CircleDot : Circle

  return (
    <li className={cn('flex min-w-0 flex-col', nested ? 'pt-2' : 'py-2')}>
      <div className="group flex min-w-0 flex-col gap-1 px-2">
        <div className="flex min-w-0 items-start gap-1">
          <button
            type="button"
            disabled={!online}
            aria-label={`${action} · ${todo.title}`}
            title={action}
            onClick={() => void (finished ? reopenTodo(todo) : completeTodo(todo))}
            className="flex size-7 shrink-0 items-center justify-center rounded-full text-fg-muted transition-colors hover:bg-hover hover:text-fg focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none disabled:opacity-50"
          >
            <Icon size={16} aria-hidden />
          </button>
          <span title={todo.title} className={cn('my-1 line-clamp-2 min-w-0 flex-1 text-ui [overflow-wrap:anywhere]', finished ? 'text-fg-muted' : 'font-semibold text-fg', dropped && 'line-through')}>
            {todo.title}
          </span>
          {dropped && <span className="mt-1 shrink-0 text-small text-fg-subtle">{t.dropped}</span>}
          {!finished && online && (
            <div className="flex shrink-0 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 has-[[aria-expanded=true]]:opacity-100">
              <Assign todo={todo} />
              <IconButton label={t.drop} size="sm" onClick={() => void dropTodo(todo)}>
                <X size={14} />
              </IconButton>
            </div>
          )}
        </div>
        {(parent || todo.notes || todo.result || todo.workspaceId || todo.threadId) && (
          <div className="flex min-w-0 flex-col gap-1 pl-8">
            {(todo.workspaceId || todo.threadId) && (
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-1">
                {todo.workspaceId && <Project id={todo.workspaceId} />}
                {todo.threadId && <Conversation id={todo.threadId} />}
              </div>
            )}
            {parent && <p title={parent.title} className="truncate text-small text-fg-subtle">{t.under(parent.title)}</p>}
            {todo.notes && <p title={todo.notes} className="line-clamp-2 text-small text-fg-muted [overflow-wrap:anywhere]">{todo.notes}</p>}
            {todo.result && <p className="selectable text-small text-fg-muted [overflow-wrap:anywhere]">{t.resultOf(todo.result)}</p>}
          </div>
        )}
      </div>
      {children.length > 0 && (
        <ul className="ml-5.5 border-l border-line-strong">
          {children.map((child) => (
            <TodoItem key={child.todo.id} node={child} nested />
          ))}
        </ul>
      )}
    </li>
  )
}

/** The project a todo belongs to, in its workspace's colour. */
function Project({ id }: { id: string }) {
  const m = useT()
  const workspace = useWorkspace(id)
  const area = useAreaClass(id)
  if (!workspace) return null
  return (
    <span className={cn('flex h-5 min-w-0 max-w-28 items-center rounded-full px-2 text-caption text-fg', area)}>
      <span title={workspaceName(m, workspace)} className="truncate">{workspaceName(m, workspace)}</span>
    </span>
  )
}

/** Hands a todo to a conversation, or back to nobody, from a list of the
 * conversations there are. */
function Assign({ todo }: { todo: TodoRow }) {
  const m = useT()
  const t = m.conversation.todos
  const threads = useThreads((s) => s.list)
  const workspaces = useWorkspaces((s) => s.list)
  const options = useMemo(() => {
    const active = threads.filter((thread) => !thread.archivedAt)
    const names = new Map(workspaces.map((w) => [w.id, workspaceName(m, w)]))
    const options: PickerOption<string>[] = [
      { value: '', label: t.noConversation, description: active.length === 0 ? t.noThreads : undefined },
    ]
    for (const thread of active) {
      const project = names.get(thread.workspaceId)
      options.push({
        value: thread.id,
        label: threadTitle(m, thread),
        group: project,
        search: `${thread.title} ${project ?? ''}`,
      })
    }
    return options
  }, [threads, workspaces, m, t])

  return (
    <Picker
      label={t.assign}
      value={todo.threadId ?? ''}
      options={options}
      onChange={(id) => void assignTodo(todo, id)}
      className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-fg-muted transition duration-100 ease-standard hover:bg-hover hover:text-fg focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
      filter={options.length > 1 ? { placeholder: t.filterThreads, empty: t.noMatch } : undefined}
    >
      <MessagesSquare size={14} aria-hidden />
    </Picker>
  )
}

/** Where the conversation working on a todo stands, as its sidebar row says
 * it (waiting for you, working, new since read); and a button into it. */
function Conversation({ id }: { id: string }) {
  const m = useT()
  const row = useThreadRow(id)
  const name = row ? threadTitle(m, row) : m.conversation.tool.openSubagent
  return (
    <span className="ml-auto flex shrink-0 items-center gap-1">
      {row && <ThreadIndicator thread={row} />}
      <IconButton label={m.conversation.todos.openThread(name)} size="sm" onClick={() => void openThread(id)}>
        <ArrowUpRight size={14} />
      </IconButton>
    </span>
  )
}

/** The archive, a month at a time: the months as buttons, and the one
 * picked under them, drawn as the todos are. None is open at first. */
function Archive({ todos }: { todos: TodoRow[] }) {
  const t = useT().conversation.todos
  const locale = useLocale((s) => s.locale)
  const [month, setMonth] = useState<string>()
  // The list comes newest ended first, so the months do too.
  const months = useMemo(() => [...new Set(todos.map(monthOf))], [todos])
  if (months.length === 0) return null
  const shown = month ? todos.filter((todo) => monthOf(todo) === month) : []
  return (
    <section className="flex flex-col gap-2">
      <h3 className="px-1 text-small font-semibold text-fg-muted">{t.archive} <span className="ml-1 tabular-nums">{todos.length}</span></h3>
      <div className="flex flex-wrap gap-2">
        {months.map((mo) => (
          <button
            key={mo}
            type="button"
            aria-pressed={mo === month}
            onClick={() => setMonth(mo === month ? undefined : mo)}
            className={cn(
              'h-7 rounded-lg px-3 text-small font-medium tabular-nums transition-colors duration-100 ease-standard focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none',
              mo === month ? 'bg-ink text-ink-fg' : 'bg-surface text-fg-muted hover:text-fg',
            )}
          >
            {monthName(mo, locale)}
          </button>
        ))}
      </div>
      {month && (shown.length > 0 ? <Group todos={shown} /> : <p className="px-1 pt-1 text-small text-fg-subtle">{t.noTasks}</p>)}
    </section>
  )
}

/** The month a todo was ended in, YYYY-MM; one still open falls back to when
 * it last moved. */
function monthOf(todo: TodoRow): string {
  return (todo.endedAt ?? todo.updatedAt).slice(0, 7)
}

/** 2026-11 as the locale says a month: 2026年11月, Nov 2026. */
function monthName(month: string, locale: string): string {
  const [y, mo] = month.split('-').map(Number)
  return new Date(y!, mo! - 1, 1).toLocaleDateString(locale, { year: 'numeric', month: 'short' })
}
