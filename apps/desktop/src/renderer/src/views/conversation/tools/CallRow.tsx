// The row most calls share: icon, title and state, opening into the
// call's details, with the request it waits on below it.

import { formatValue, parseArguments, waitsForAnswer, waitsForApproval } from '@ollupi/core'
import type { ApprovalRequestParams, ItemRow } from '@ollupi/protocol'
import { Badge, Block, cn, Details, ProcessRow } from '@ollupi/ui'
import { Ban, Plug, ShieldCheck, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { usePendingRequest, type PendingRequest } from '../../../domains/requests'
import { useT, type Messages } from '../../../i18n'
import { duration } from '../../../i18n/format'
import { CodeBlock, CopyButton } from '../../common/CodeBlock'
import { ApprovalCard } from '../../requests/ApprovalCard'
import { QuestionsCard } from '../../requests/QuestionsCard'

/** A call run in the background (taskId) says so beside its title; it
 * comes in already read as it ran (asRan), its report's state in place of
 * its own. */
export function CallRow({
  item,
  icon: Icon,
  title,
  badge,
  failure,
  children,
  after,
}: {
  item: ItemRow
  icon: LucideIcon
  title: ReactNode
  badge?: ReactNode
  failure: string | undefined
  children?: ReactNode
  /** Shown below the row and its pending request. */
  after?: ReactNode
}) {
  const m = useT()
  return (
    <div className="flex flex-col gap-2">
      <ProcessRow
        icon={<Icon size={14} className={cn(failure && 'text-danger')} />}
        title={title}
        badge={
          <>
            {badge}
            {item.taskId && <span className="shrink-0 text-small text-fg-subtle">{m.conversation.tool.background}</span>}
          </>
        }
        meta={<CallMeta item={item} failure={failure} />}
      >
        {children}
      </ProcessRow>
      <PendingHere item={item} />
      {after}
    </div>
  )
}

/** The call's duration and state as ollupi records it (see ItemStatus).
 * Success is the norm and carries no mark. */
function CallMeta({ item, failure }: { item: ItemRow; failure: string | undefined }) {
  const approvalAsked = usePendingRequest(item.id)?.kind === 'approval'
  const m = useT()
  // A call the server hands to this device waits on it, not on the model:
  // the row says so instead of turning.
  const client = item.client
  let mark: ReactNode
  switch (item.status) {
    case 'pending':
      // Validated and frozen, but not run: an approval waiting below says
      // so itself; otherwise it is about to run.
      mark = approvalAsked || waitsForApproval(item) ? null : client ? (
        <Badge tone="accent">{m.conversation.tool.askingDevice(client.deviceName)}</Badge>
      ) : (
        <span>{m.conversation.activity.preparing}</span>
      )
      break
    case 'inProgress':
      mark = waitsForAnswer(item) ? (
        <Badge tone="accent">{m.conversation.tool.waiting}</Badge>
      ) : client ? (
        <Badge tone="accent">{m.conversation.tool.onDevice(client.deviceName)}</Badge>
      ) : (
        <span>{m.conversation.todos.inProgress}</span>
      )
      break
    case 'completed':
    case 'failed':
      mark = failure && <span className="text-danger">{failure}</span>
      break
    case 'declined':
      mark = (
        <span className="flex items-center gap-1 text-fg-muted">
          <Ban size={14} /> {m.conversation.tool.declined}
        </span>
      )
      break
  }
  // A call the person allowed keeps saying so once it has run (DESIGN.md 3.2).
  const decision = item.approval?.decision
  const allowed = decision && decision !== 'decline' && (
    <span className="flex items-center gap-1">
      <ShieldCheck size={14} /> {m.conversation.tool.allowed[decision]}
    </span>
  )
  return (
    <>
      {allowed}
      {item.completedAt && duration(m, item.startedAt, item.completedAt)}
      {mark}
    </>
  )
}

/** A call failed when ollupi recorded it so. */
export function statusFailure(m: Messages, item: ItemRow): string | undefined {
  return item.status === 'failed' ? m.conversation.tool.failed : undefined
}

/** The request this call waits on, once the gateway has sent it. */
function PendingHere({ item }: { item: ItemRow }) {
  const request = usePendingRequest(item.id)
  const m = useT()
  if (request) return <RequestCard request={request} />
  if (waitsForApproval(item)) return <div className="pl-5 text-small text-fg-subtle">{m.conversation.tool.waitingApproval}</div>
  return null
}

export function RequestCard({ request }: { request: PendingRequest }) {
  return request.kind === 'approval' ? <ApprovalCard request={request} /> : <QuestionsCard request={request} />
}

/** Each part has an independent scroll area and copies the entire value,
 * even when it wraps or extends below the fold. */
export function ToolText({ label, text, failed }: { label: string; text: string; failed?: boolean }) {
  const t = useT().conversation.tool
  return (
    <Block
      className="gap-1 p-3"
      label={<span className={cn('font-semibold', failed ? 'text-danger' : 'text-fg-muted')}>{label}</span>}
      actions={<CopyButton text={text} label={t.copyPart(label)} />}
    >
      <pre className={cn('selectable max-h-80 overflow-auto font-mono text-small wrap-anywhere whitespace-pre-wrap', failed && 'text-danger')}>{text}</pre>
    </Block>
  )
}

export function ArgumentsAndResult({ item }: { item: ItemRow }) {
  // Arguments that are not valid JSON are shown as the model wrote them.
  const args = parseArguments(item)
  const shown = args === undefined ? item.arguments : JSON.stringify(args, null, 2)
  const output = formatValue(item.result?.output)
  const t = useT().conversation.tool
  const params = shown && <ToolText label={t.arguments} text={shown} />
  return (
    <>
      {(item.server || item.tool) && (
        <div className="selectable flex flex-wrap items-center gap-x-2 text-small wrap-anywhere text-fg-muted">
          {item.server && <><Plug size={14} aria-hidden /><span>{item.server}</span><span aria-hidden>/</span></>}
          <span className="font-mono text-fg">{item.tool}</span>
        </div>
      )}
      {item.error && <ErrorText text={item.error} />}
      {output ? <ToolText label={t.result} text={output} /> : item.status === 'completed' && !item.error && (
        <p className="text-small text-fg-muted">{t.noResult}</p>
      )}
      {shown && (output || item.error) ? (
        <Details className="my-0 text-small font-medium text-fg-muted" summary={t.arguments}>
          {params}
        </Details>
      ) : params}
    </>
  )
}

export function ErrorText({ text }: { text: string }) {
  const t = useT().conversation.tool
  return <ToolText label={t.error} text={text} failed />
}

/** An approval of any call: the tool's name and the arguments the model
 * gave. */
export const argumentsApproval = {
  title: (m: Messages, _call: unknown, params: ApprovalRequestParams) => m.requests.approval.tool(params.tool),
  Body: ArgumentsApproval,
}

function ArgumentsApproval({ params }: { params: ApprovalRequestParams }) {
  const m = useT()
  return (
    <CodeBlock
      code={JSON.stringify(params.arguments, null, 2)}
      label={params.server ? m.requests.approval.serverArguments(params.server) : m.requests.approval.arguments}
    />
  )
}
