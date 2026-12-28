import type { turnTasks } from '@ollupi/core'
import type { Plan } from '@ollupi/protocol'
import { cn } from '@ollupi/ui'
import { ArrowUpRight, Circle, CircleAlert, CircleCheck, CircleDot } from 'lucide-react'
import { openThread } from '../../domains/conversation'
import { useT } from '../../i18n'

/** Only steps marked complete by the main agent count, even after a report arrives. */
export function PlanProgress({ plan }: { plan: Plan }) {
  const t = useT().conversation.tasks
  const done = plan.plan.filter((step) => step.status === 'completed').length
  const total = plan.plan.length
  return (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      <span aria-hidden className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-fg/10">
        <span className="block h-full rounded-full bg-ink" style={{ width: `${(done / total) * 100}%` }} />
      </span>
      <span className="text-small font-medium text-fg-muted tabular-nums">{t.done(done, total)}</span>
    </span>
  )
}

export function PlanSteps({ plan, tasks }: { plan: Plan; tasks?: ReturnType<typeof turnTasks> }) {
  const m = useT()
  const labels = m.conversation.tasks.status
  const shared = plan.plan.some((s) => s.owner && s.owner !== 'main')
  return (
    <>
      {plan.explanation && <p className="selectable text-ui wrap-anywhere text-fg-muted">{plan.explanation}</p>}
      <ol className="flex flex-col gap-3">
        {plan.plan.map((step, i) => {
          const owner = step.owner && step.owner !== 'main' ? step.owner : undefined
          const assignment = step.id ? tasks?.assigned.get(step.id) : undefined
          const threadId = assignment?.threadId
          const failed = assignment?.status === 'failed'
          const done = step.status === 'completed'
          const active = assignment ? assignment.status === 'pending' : !tasks?.historical && step.status === 'in_progress'
          const Icon = failed ? CircleAlert : done ? CircleCheck : active ? CircleDot : Circle
          const content = (
            <>
              <Icon size={16} aria-hidden className={cn('mt-0.5 shrink-0', failed ? 'text-danger' : active ? 'text-ink' : 'text-fg-subtle')} />
              <span className="flex min-w-0 flex-1 flex-col gap-1 wrap-anywhere">
                <span className={cn('text-ui', active || failed ? 'font-semibold text-fg' : done ? 'text-fg-muted' : 'text-fg')}>{step.step}</span>
                {shared && (
                  <span className="flex flex-wrap justify-between gap-x-2 text-small text-fg-muted">
                    <span>{owner ? m.skills.agents[`${owner}-sub-agent`].name : m.skills.agents.main.name}</span>
                    {assignment && <span className={cn(failed && 'text-danger')}>{labels[assignment.status]}</span>}
                  </span>
                )}
              </span>
              {threadId && <ArrowUpRight size={14} aria-hidden className="mt-0.5 shrink-0 text-ink" />}
            </>
          )
          return (
            <li key={step.id ?? i}>
              {threadId ? (
                <button
                  type="button"
                  className="flex w-full items-start gap-2 rounded-lg text-left hover:bg-hover focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
                  title={m.conversation.tool.openSubagent}
                  onClick={() => void openThread(threadId)}
                >
                  {content}
                </button>
              ) : <div className="selectable flex items-start gap-2">{content}</div>}
            </li>
          )
        })}
      </ol>
    </>
  )
}
