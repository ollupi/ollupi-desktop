import { turnTasks, type Timeline } from '@ollupi/core'
import { cn, ListSkeleton } from '@ollupi/ui'
import { ArrowUpRight } from 'lucide-react'
import { openThread } from '../../domains/conversation'
import { useLocale, useT } from '../../i18n'
import { clockTime } from '../../i18n/format'
import { PlanProgress, PlanSteps } from './PlanSteps'
import { SidePanel } from './SidePanel'

/** The current turn, or the last ended turn. A launch without a matching
 * step still has its own conversation and must stay reachable. */
export function TasksPanel({ timeline }: { timeline?: Timeline }) {
  const m = useT()
  const t = m.conversation.tasks
  const locale = useLocale((s) => s.locale)
  const tasks = timeline && turnTasks(timeline)
  const current = tasks?.current
  const delegated = tasks?.delegated ?? []
  const at = current && (current.item.completedAt ?? current.item.startedAt)
  return (
    <SidePanel panel="tasks" title={t.title} closeLabel={t.close}>
      <div className="flex flex-col gap-4 px-1">
        {!timeline ? <ListSkeleton rows={3} row="h-10" /> : (
          <>
            {(current || delegated.length > 0) && (
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-title">{tasks?.historical ? t.previous : t.current}</h3>
                {at && <time dateTime={at} title={new Date(at).toLocaleString(locale)} className="text-small text-fg-muted tabular-nums">{t.updated(clockTime(m, locale, at))}</time>}
              </div>
            )}
            {timeline.hasMore && <p className="text-small text-fg-muted">{t.partial}</p>}
            {current && (
              <section className="flex flex-col gap-4">
                {tasks.beforeSteer && <p className="text-small font-medium text-fg-muted">{t.beforeSteer}</p>}
                <PlanProgress plan={current.plan} />
                <PlanSteps plan={current.plan} tasks={tasks} />
              </section>
            )}
            {delegated.length > 0 && (
              <section className="flex flex-col gap-2">
                <h3 className="text-ui font-semibold">{t.delegated} · {delegated.length}</h3>
                <ul className="divide-y divide-line">
                  {delegated.map((task) => (
                    <li key={task.id}>
                      <button
                        type="button"
                        className="flex w-full items-start gap-2 rounded-lg py-2 text-left hover:bg-hover focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
                        title={m.conversation.tool.openSubagent}
                        onClick={() => void openThread(task.threadId)}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-ui wrap-anywhere">{task.title || m.conversation.screen.subagent}</span>
                          <span className="flex flex-wrap justify-between gap-x-2 text-small text-fg-muted">
                            <span>{task.role ? m.skills.agents[task.role].name : m.conversation.screen.subagent}</span>
                            <span className={cn(task.status === 'failed' && 'text-danger')}>{t.status[task.status]}</span>
                          </span>
                        </span>
                        <ArrowUpRight size={16} aria-hidden className="mt-0.5 shrink-0 text-ink" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {!current && !delegated.length && !timeline.hasMore && <p className="text-ui text-fg-muted">{t.empty}</p>}
          </>
        )}
      </div>
    </SidePanel>
  )
}
