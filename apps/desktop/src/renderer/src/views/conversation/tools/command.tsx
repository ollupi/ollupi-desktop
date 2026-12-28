// run_command: the frozen command, what it printed and how it exited.

import { commandFailed, commandLine, formatValue, type ToolCall } from '@ollupi/core'
import type { CommandOutput, ItemRow } from '@ollupi/protocol'
import { Badge, cn } from '@ollupi/ui'
import { Folder, Terminal } from 'lucide-react'
import { useT } from '../../../i18n'
import { CopyButton } from '../../common/CodeBlock'
import { CallRow, ErrorText, ToolText } from './CallRow'
import type { ToolView } from './types'

type Command = Extract<ToolCall, { kind: 'command' }>

export const command: ToolView<Command> = {
  title: (_m, call) => commandLine(call.command),
  failure(m, { output }, item) {
    // A command that exits non-zero or is killed failed, though the call
    // itself completed.
    if (item.status === 'failed' && (!output || !commandFailed(output))) return m.conversation.tool.failed
    if ((item.status === 'completed' || item.status === 'failed') && output && commandFailed(output)) return output.signal || m.conversation.tool.exit(output.exit_code)
    return undefined
  },
  Call: CommandCall,
  approval: {
    title: (m, call) => (call.command.escalated ? m.requests.approval.commandFullAccess : m.requests.approval.command),
    // Approving runs exactly this program, arguments and directory.
    subject: (call) => commandLine(call.command),
    // Where it runs is certain; what the command does is its own words above.
    consequence: (m, call) => m.requests.approval.runsIn(call.command.cwd.split('/').filter(Boolean).at(-1) ?? call.command.cwd),
    Body: ({ call }) => <CommandPlace command={call.command} />,
    showsContent: true,
  },
}

function CommandCall({ item, call }: { item: ItemRow; call: Command }) {
  const m = useT()
  return (
    <CallRow
      item={item}
      icon={Terminal}
      title={<span className="font-mono text-small">{command.title(m, call)}</span>}
      badge={call.command.escalated && <Badge tone="warning">{m.conversation.tool.fullAccess}</Badge>}
      failure={command.failure(m, call, item)}
    >
      <CommandDetails item={item} call={call} />
    </CallRow>
  )
}

function CommandDetails({ item, call: { command: cmd, output: out } }: { item: ItemRow; call: Command }) {
  const t = useT().conversation.tool
  const raw = !out && formatValue(item.result?.output)
  return (
    <>
      {item.error && <ErrorText text={item.error} />}
      {out && <CommandOutputView output={out} />}
      {raw && <ToolText label={t.result} text={raw} />}
      <div className="flex items-start gap-2 text-small text-fg-muted">
        <Folder size={14} className="mt-0.5 shrink-0" aria-label={t.directory} />
        <span className="selectable min-w-0 flex-1 font-mono wrap-anywhere whitespace-pre-wrap">{cmd.cwd}</span>
        <CopyButton text={cmd.cwd} label={t.copyPart(t.directory)} />
      </div>
      <ToolText label={t.command} text={commandLine(cmd)} />
    </>
  )
}

/** stderr is also used for progress by successful commands. Only highlight
 * it as a failure when the command failed. Never concatenate the streams. */
function CommandOutputView({ output: out }: { output: CommandOutput }) {
  const t = useT().conversation.tool
  const failed = commandFailed(out)
  return (
    <>
      {/* The row already shows the failing exit code or signal. */}
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-small wrap-anywhere text-fg-muted empty:hidden">
        {(!failed || out.signal) && <span className={cn('tabular-nums', out.exit_code !== 0 && 'text-danger')}>{t.exit(out.exit_code)}</span>}
        {out.timed_out_after_sec != null && <span className="text-danger">{t.timeout(out.timed_out_after_sec)}</span>}
        {out.truncated && <span>{t.truncated}</span>}
        {out.sandbox_denials?.map((d, i) => <span key={i} className="text-danger">{t.sandboxDenial(d)}</span>)}
        {!out.stdout && !out.stderr && <span>{t.noOutput}</span>}
      </div>
      {out.stderr && <ToolText label={t.stderr} text={out.stderr} failed={failed} />}
      {out.stdout && <ToolText label={t.stdout} text={out.stdout} />}
    </>
  )
}

/** The folded detail of a command approval: the folder it runs in, in
 * full, and the command to copy; the command itself is the card's subject. */
function CommandPlace({ command: cmd }: { command: Command['command'] }) {
  const m = useT()
  return (
    <div className="flex items-center gap-2 text-small text-fg-muted">
      <span className="shrink-0">{m.requests.approval.folder}</span>
      <span className="selectable min-w-0 flex-1 font-mono break-all">{cmd.cwd}</span>
      <CopyButton text={commandLine(cmd)} label={m.requests.approval.copyCommand} />
    </div>
  )
}
