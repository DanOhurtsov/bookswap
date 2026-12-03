'use client'

import type { LibraryResponse } from '@bookswap/shared'
import { useQuery } from '@tanstack/react-query'
import { describeError } from '@/app/lib/api'
import { fetchOwnLibrary } from '../api/add-search'
import { isOwned } from './quick-add-card'
import type { QuickAddSlot } from './quick-add-slots'

/** The person's active copies (`GET /me/library`). */
export const OWN_LIBRARY_QUERY_KEY = ['own-library'] as const

/**
 * What the refine screen knows of the person's library. Only an answer read since the screen opened is
 * `known`: a cached one may predate a copy added elsewhere, so it does not count until it is read again.
 */
export type LibraryCheck =
  | { status: 'checking' }
  | { status: 'failed'; message: string }
  | { status: 'known'; library: LibraryResponse }

/** The slice of TanStack's `useQuery` result that `libraryCheckOf` reads. */
export type LibraryQueryState = {
  status: 'pending' | 'error' | 'success'
  data: LibraryResponse | undefined
  error: unknown
  isFetching: boolean
  isFetchedAfterMount: boolean
}

export function libraryCheckOf(query: LibraryQueryState): LibraryCheck {
  if (query.status === 'success' && query.isFetchedAfterMount && query.data !== undefined) {
    return { status: 'known', library: query.data }
  }
  // A failure being asked again is a check in progress, not a failure to show.
  if (query.status === 'error' && !query.isFetching) {
    return { status: 'failed', message: describeError(query.error) }
  }

  return { status: 'checking' }
}

/** Active copies of `editionId` on the shelf. The library lists only active ones (no archive). */
export function activeCopiesOf(library: LibraryResponse, editionId: string): number {
  return library.groups
    .filter((group) => group.edition.id === editionId)
    .reduce((count, group) => count + group.copies.length, 0)
}

export type EditionAddState = {
  /** `isOwned` of this edition: the library has an active copy, or this session confirmed an add. */
  owned: boolean
  /**
   * Why the first add waits: the library is still being read, or could not be. Never set once the edition
   * is known to be owned, nor for an operation already started — retrying it is not a first add.
   */
  held: Exclude<LibraryCheck, { status: 'known' }> | undefined
}

/**
 * Whether «Додати до бібліотеки» may be offered for `editionId`. Not being on the search page proves
 * nothing, so the library itself decides; until it has, nothing is offered as the first copy.
 */
export function editionAddState(
  slot: QuickAddSlot | undefined,
  check: LibraryCheck,
  editionId: string,
): EditionAddState {
  const owned = isOwned(
    slot,
    check.status === 'known'
      ? { activeCount: activeCopiesOf(check.library, editionId) }
      : undefined,
  )
  const started = slot?.status === 'pending' || slot?.status === 'unknown'

  return { owned, held: owned || started || check.status === 'known' ? undefined : check }
}

export type LibraryCheckApi = {
  check: LibraryCheck
  /** Read the library again after a failure. */
  retry: () => void
}

/**
 * The library as the refine screen reads it: once per screen, above its per-edition form, so choosing
 * another edition answers from the same read instead of asking again.
 */
export function useLibraryCheck(): LibraryCheckApi {
  const query = useQuery({
    queryKey: OWN_LIBRARY_QUERY_KEY,
    queryFn: ({ signal }) => fetchOwnLibrary(signal),
  })

  return {
    check: libraryCheckOf(query),
    retry: () => {
      void query.refetch()
    },
  }
}
