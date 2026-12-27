import type { ToolCall } from '@ollupi/core'
import { createContext, useContext } from 'react'
import type { ToolView } from './types'

// Subagent approvals may refer to a different tool than the enclosing row.
type Lookup = <C extends ToolCall>(call: C) => ToolView<C>
export const ToolViewLookup = createContext<Lookup | null>(null)

export function useToolView<C extends ToolCall>(call: C): ToolView<C> {
  const lookup = useContext(ToolViewLookup)
  if (!lookup) throw new Error('Tool views require a registry')
  return lookup(call)
}
