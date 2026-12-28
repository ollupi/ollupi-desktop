// Only the current activity is visible until the person opens the process.
// Questions and approvals stay outside the disclosure.
import { callOf, groupReads, summarizeProcess, type ProcessSummary } from '@ollupi/core'
import type { ItemRow } from '@ollupi/protocol'
import { ProcessRow, useTooltip } from '@ollupi/ui'
import { ChevronRight } from 'lucide-react'
import { useId, useLayoutEffect, useMemo, useState } from 'react'
import { useWaitingItems } from '../../domains/requests'
import { useNavigation } from '../../domains/navigation'
import { useT, type Messages } from '../../i18n'
import { duration } from '../../i18n/format'
import { TravelingWolf } from '../common/wolf/WolfCanvas'
import type { Activity } from './activity'
import { ItemView } from './items/ItemView'
import { AgentMessage } from './items/Messages'
import { ReadsRow } from './tools/ReadsRow'
import { viewOf } from './tools'

export function Process({ items, activity, planId, endedAt }: {
  items: ItemRow[]
  activity?: Activity
  planId?: string
  endedAt: string | undefined
}) {
  const m = useT()
  const [chosen, setChosen] = useState(false)
  const waiting = useWaitingItems(items)
  const details = items.filter(item =>
    !waiting.includes(item) &&
    !(item.type === 'toolCall' && item.server === 'plan' && item.tool === 'update_plan' &&
      item.status === 'completed' && item.id !== planId),
  )
  const focused = useNavigation((s) => !!s.focus && details.some(i => i.id === s.focus!.itemId))
  useLayoutEffect(() => {
    if (focused) setChosen(true)
  }, [focused])

  const open = focused || chosen
  const steps = details.length ? <Steps items={details} /> : null
  if (activity && !waiting.length) {
    return (
      <LiveProcess activity={activity} open={open} onToggle={() => setChosen(!open)}>
        {steps}
      </LiveProcess>
    )
  }
  if (!steps) return waiting.length ? <Steps items={waiting} /> : null
  const failed = failures(m, details)
  return (
    <>
      <ProcessRow
        title={
          <>
            {summaryLine(m, summarizeProcess(details), endedAt)}
            {failed > 0 && <span className="text-danger">{m.conversation.process.separator}{m.conversation.process.failed(failed)}</span>}
          </>
        }
        open={open}
        onOpenChange={setChosen}
      >
        {steps}
      </ProcessRow>
      {waiting.length > 0 && <Steps items={waiting} />}
    </>
  )
}

function LiveProcess({ activity, open, onToggle, children }: {
  activity: Activity
  open: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  const m = useT()
  const id = useId()
  const tip = useTooltip({ label: activity.label, hint: children ? m.common.details : undefined })
  return (
    <div>
      <button
        type="button"
        aria-label={activity.label}
        aria-expanded={children ? open : undefined}
        aria-controls={children && open ? id : undefined}
        aria-disabled={!children}
        onClick={children ? onToggle : undefined}
        className="flex h-14 max-w-full items-center gap-2 rounded-lg text-ui text-fg-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-focus"
        {...tip.trigger}
      >
        <span className="shrink-0" aria-hidden>
          <TravelingWolf pose="play" symbol={activity.symbol} size={72} trackCursor={false} />
        </span>
        <span className="min-w-0 truncate">{activity.label}</span>
        {children && <ChevronRight size={14} className={open ? 'shrink-0 rotate-90' : 'shrink-0'} aria-hidden />}
      </button>
      {tip.tooltip}
      <span role="status" className="sr-only">{activity.label}</span>
      {open && children && <div id={id} className="mt-2 ml-1.5 border-l border-line pl-3.5">{children}</div>}
    </div>
  )
}

function Steps({ items }: { items: ItemRow[] }) {
  const shown = useMemo(() => groupReads(items), [items])
  return (
    <div className="flex flex-col gap-3">
      {shown.map((g) =>
        g.kind === 'reads' ? (
          <ReadsRow key={g.items[0]!.id} group={g} />
        ) : (
          // Takes no box, so the gap stays; a search finds the item by it.
          <div key={g.item.id} data-item-id={g.item.id} className="contents">
            {g.item.type === 'agentMessage' ? <AgentMessage item={g.item} quiet /> : <ItemView item={g.item} />}
          </div>
        ),
      )}
    </div>
  )
}

/** "Looked at 9 files, changed 1 file": what was done, in the person's
 * words, the kinds they care about first. Times, line counts and models are
 * one step further, on the turn's hover line and in the steps themselves. */
function summaryLine(m: Messages, s: ProcessSummary, endedAt: string | undefined): string {
  const p = m.conversation.process
  const done = [
    // What the hub did for the user comes before how it looked around.
    s.handoffs > 0 && p.handoffs(s.handoffs),
    s.reads > 0 && p.reads(s.reads),
    s.searches > 0 && p.searches(s.searches),
    s.filesChanged > 0 && p.filesChanged(s.filesChanged),
    s.commands > 0 && p.commands(s.commands),
    s.tools > 0 && p.tools(s.tools),
    s.subagents > 0 && p.subagents(s.subagents),
    s.followups > 0 && p.followups(s.followups),
  ].filter(Boolean)
  return done.length ? done.join(p.separator) : p.worked(duration(m, s.startedAt, s.completedAt ?? endedAt))
}

/** The steps that failed, as their own rows say: a call by its view's
 * rule (a command by its exit), an error always. */
function failures(m: Messages, items: ItemRow[]): number {
  return items.filter((i) => {
    if (i.type === 'error') return true
    if (i.type !== 'toolCall') return false
    const call = callOf(i)
    return !!viewOf(call).failure(m, call, i)
  }).length
}
