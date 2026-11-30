import type { Visibility } from '@bookswap/shared'
import { copyVisibleTo, isVisibleTo, type ViewerRole } from '../access/visibility'

/**
 * BS-154: what one person can see about others in bulk — the pure half of `PairFactsService`.
 * The service reads rows in a fixed number of queries; these functions only count them.
 */

export interface ShelfOwner {
  id: string
  libraryVisibility: Visibility
}

/** `Copy` rows grouped by owner and visibility: `copy.groupBy` gives one line per pair. */
export interface CopyCountRow {
  ownerId: string
  visibility: Visibility
  count: number
}

/**
 * Each owner's copies `role` may see — the same §9 rule `LibraryService.listOf` filters a shelf with
 * (`copyVisibleTo`), applied to counts instead of rows. `null` where the whole shelf is closed to
 * `role`: «0 книжок» would claim an empty shelf the viewer simply may not see.
 */
export function visibleCopyCounts(
  owners: readonly ShelfOwner[],
  rows: readonly CopyCountRow[],
  role: ViewerRole,
): Map<string, number | null> {
  const counts = new Map<string, number | null>()

  for (const owner of owners) {
    counts.set(owner.id, isVisibleTo(role, owner.libraryVisibility) ? 0 : null)
  }

  const visibilityOf = new Map(owners.map((owner) => [owner.id, owner.libraryVisibility]))

  for (const row of rows) {
    const library = visibilityOf.get(row.ownerId)
    const current = counts.get(row.ownerId)

    if (library === undefined || current === undefined || current === null) continue
    if (copyVisibleTo(role, library, row.visibility)) counts.set(row.ownerId, current + row.count)
  }

  return counts
}
