import type { ThreadListResult, ThreadRow } from '@ollupi/protocol'
import { compareThreads, isListed } from './threads'

/** A list page is a snapshot at its own commit. Equal versions may restore a
 * row dropped by an earlier refresh. A later event (including deletion) wins. */
export function mergeThreadPages(
  held: readonly ThreadRow[],
  versions: ReadonlyMap<string, number>,
  pages: readonly ThreadListResult[],
  archived: boolean,
): { list: ThreadRow[]; versions: Map<string, number> } {
  const rows = new Map(held.map(row => [row.id, row]))
  const next = new Map(versions)
  for (const page of pages) {
    for (const row of page.data) {
      if ((next.get(row.id) ?? -1) > page.seq) continue
      next.set(row.id, page.seq)
      if (isListed(row) && (archived ? !!row.archivedAt : !row.archivedAt && !row.hubHistory)) rows.set(row.id, row)
      else rows.delete(row.id)
    }
  }
  return { list: [...rows.values()].sort(compareThreads), versions: next }
}
