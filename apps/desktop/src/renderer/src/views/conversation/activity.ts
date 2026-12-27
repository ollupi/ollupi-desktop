import { activeTurn, awaitedReports, callOf, waitingFor, type Timeline, type TurnPart } from '@ollupi/core'
import type { ItemRow, ThreadStatus } from '@ollupi/protocol'
import type { Messages } from '../../i18n'
import type { BallSymbol } from '../common/wolf/ball'

type Words = Messages['conversation']
export type Activity = { symbol: BallSymbol; label: string }
export type TurnStatus = (Activity & { waiting?: false }) | { waiting: true; label: string; symbol?: never }

const basename = (path: string) => path.split(/[\\/]/).pop() || path

// Identify the executable, never a substring of a command or its output.
function programSymbol(program: string): BallSymbol {
  const name = program.toLowerCase().replace(/\.exe$/, '')
  if (/^python(?:[23](?:\.\d+)?)?$/.test(name)) return 'python'
  if (['node', 'nodejs', 'bun', 'deno'].includes(name)) return 'js'
  if (name === 'git') return 'git'
  if (['rg', 'grep', 'find', 'fd'].includes(name)) return 'search'
  return 'command'
}

/** The small status surface deliberately omits arguments, prompts and full paths. */
export function toolActivity(item: ItemRow, m: Words): Activity {
  const call = callOf(item)
  const a = m.activity
  switch (call.kind) {
    case 'read': return { symbol: 'read', label: a.read(basename(call.args.path)) }
    case 'file': return { symbol: 'write', label: a.write(basename(call.change.path)) }
    case 'command': {
      const program = basename(call.command.program)
      return { symbol: programSymbol(program), label: a.run(program) }
    }
    case 'glob': return { symbol: 'search', label: a.find }
    case 'grep': return { symbol: 'search', label: a.search }
    case 'plan': return { symbol: 'plan', label: a.plan }
    case 'subagent': return { symbol: 'agent', label: a.delegate }
    case 'handoff': return { symbol: 'agent', label: a.handoff }
    case 'followup': return { symbol: 'search', label: a.followup }
    case 'modelChange': return { symbol: 'tool', label: a.model }
    case 'question': return { symbol: 'reply', label: a.question }
    case 'tool':
      // Some built-ins have no prepared execution yet, or omit it on a remote device.
      switch (item.tool) {
        case 'run_command': return { symbol: 'command', label: a.command }
        case 'edit_file':
        case 'write_file': return { symbol: 'write', label: a.file }
        case 'read_file': return { symbol: 'read', label: a.reading }
        case 'web_fetch': return { symbol: 'web', label: a.web }
        case 'web_search': return { symbol: 'search', label: a.webSearch }
      }
      return {
        symbol: item.tool?.startsWith('browser_') ? 'web' : 'tool',
        label: call.name ? a.use(call.name) : m.screen.working,
      }
  }
}

export function turnStatus(timeline: Timeline, status: ThreadStatus | undefined, m: Words): TurnStatus | undefined {
  const turn = activeTurn(timeline)
  if (!turn) return
  const waiting = waitingFor(timeline, status ?? timeline.thread.status)
  if (waiting) {
    return { waiting: true, label: waiting === 'approval' ? m.screen.waitingApproval : m.screen.waitingAnswer }
  }
  const awaited = awaitedReports(timeline)
  if (awaited) {
    return { symbol: 'agent', label: m.screen.awaiting(awaited.subagents, awaited.tasks) }
  }
  // Parallel tools may finish out of order. Prefer work already under way to queued calls.
  const own = timeline.items.filter(item => item.turnId === turn.id)
  const active = own.findLast(item => item.status === 'inProgress')
  if (active?.type === 'toolCall') return toolActivity(active, m)
  if (active?.type === 'agentMessage') return { symbol: 'reply', label: m.activity.reply }
  if (active?.type === 'contextCompaction') return { symbol: 'plan', label: m.activity.compact }
  if (active?.type === 'memoryContext') return { symbol: 'read', label: m.activity.memory }
  const pending = own.findLast(item => item.status === 'pending' && item.type === 'toolCall')
  if (!active && pending) {
    const label = pending.client ? m.tool.askingDevice(pending.client.deviceName) : m.activity.preparing
    return { symbol: toolActivity(pending, m).symbol, label }
  }
  return { symbol: 'think', label: m.items.thinking }
}

// The active process sits after the last user message, before a streamed
// answer. Use an empty row until the first visible step arrives.
export function withLiveProcess(parts: TurnPart[]): { parts: TurnPart[]; live: TurnPart } {
  const index = parts.length - (parts.at(-1)?.kind === 'answer' ? 1 : 0)
  const previous = parts[index - 1]
  if (previous?.kind === 'process') return { parts, live: previous }
  const live: TurnPart = { kind: 'process', items: [] }
  return { parts: [...parts.slice(0, index), live, ...parts.slice(index)], live }
}
