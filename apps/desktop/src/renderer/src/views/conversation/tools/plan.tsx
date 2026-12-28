// update_plan: the steps and how many are done, as a block of its own.

import { turnTasks, type ToolCall } from '@ollupi/core'
import type { ItemRow } from '@ollupi/protocol'
import { Block } from '@ollupi/ui'
import { ListChecks } from 'lucide-react'
import { openPanel } from '../../../domains/navigation'
import { useT } from '../../../i18n'
import { useCurrentTimeline } from '../CurrentTimeline'
import { PlanProgress, PlanSteps } from '../PlanSteps'
import { argumentsApproval, statusFailure } from './CallRow'
import type { ToolView } from './types'

type Plan = Extract<ToolCall, { kind: 'plan' }>

export const plan: ToolView<Plan> = {
  title: (m) => m.common.tool.plan,
  failure: (m, _call, item) => statusFailure(m, item),
  Call: PlanCall,
  approval: argumentsApproval,
}

function PlanCall({ item, call }: { item: ItemRow; call: Plan }) {
  const m = useT()
  const timeline = useCurrentTimeline()
  const tasks = timeline && turnTasks(timeline)
  // Older snapshots must never link to the newest turn's assignments.
  const current = tasks?.current?.item.id === item.id ? tasks : undefined
  return (
    <Block
      className="gap-3 p-4"
      label={
        <span className="flex items-center gap-2 text-ui font-semibold text-fg">
          <ListChecks size={16} aria-hidden /> {m.conversation.tool.plan}
          <PlanProgress plan={call.plan} />
        </span>
      }
      actions={current && (
        <button type="button" onClick={() => openPanel('tasks')} className="h-7 rounded-lg px-2 text-small font-medium text-ink hover:bg-hover focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none">
          {m.conversation.tasks.open}
        </button>
      )}
    >
      <PlanSteps plan={call.plan} tasks={current} />
    </Block>
  )
}
