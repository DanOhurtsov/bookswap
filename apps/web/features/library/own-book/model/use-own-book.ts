'use client'

import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { HistoryEntry, OwnBookResponse, UpdateCopyRequest } from '@bookswap/shared'
import { ApiRequestError, describeError } from '@/app/lib/api'
import { fetchCopyHistory, fetchOwnBook, updateOwnCopy } from '../api/own-book-requests'

/** One resource, one key (CONVENTIONS §3.9): the reads and the writes below name them. */
export const ownBookQueryKey = (entryId: string) => ['own-book', entryId] as const

export const copyHistoryQueryKey = (entryId: string) => ['copy-history', entryId] as const

export type OwnBookState =
  | { status: 'loading' }
  /** 404: not this person's copy, or no such copy — the page cannot tell them apart, and must not. */
  | { status: 'not-found'; message: string }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: OwnBookResponse }

export interface CopySave {
  pending: boolean
  error: unknown
  /** `true` once the server has accepted the change and the page shows it. */
  save: (body: UpdateCopyRequest) => Promise<boolean>
  clearError: () => void
}

export interface OwnBook {
  state: OwnBookState
  retry: () => void
  /** The edit form's `PATCH`. */
  edit: CopySave
  /** The «Можна попросити» switch's `PATCH`: its own pending flag and failure, apart from the form. */
  availability: CopySave
  /** A loan was recorded on this copy elsewhere (a handover form): read the copy and its history again. */
  refresh: () => Promise<void>
}

/**
 * A `PATCH` of this copy. The answer is put into the cache at once and the entry is then
 * invalidated, so the page shows what was saved even if the refresh that follows fails.
 */
function useCopySave(entryId: string): CopySave {
  const queryClient = useQueryClient()
  const key = ownBookQueryKey(entryId)
  const mutation = useMutation({
    mutationFn: (body: UpdateCopyRequest) => updateOwnCopy(entryId, body),
    onSuccess: ({ copy }) => {
      queryClient.setQueryData<OwnBookResponse>(key, (current) =>
        current === undefined ? current : { ...current, copy },
      )

      return queryClient.invalidateQueries({ queryKey: key })
    },
  })

  async function save(body: UpdateCopyRequest): Promise<boolean> {
    try {
      await mutation.mutateAsync(body)

      return true
    } catch {
      // The failure is on `mutation.error`; whoever asked keeps its draft and shows it.
      return false
    }
  }

  return {
    pending: mutation.isPending,
    error: mutation.error ?? undefined,
    save,
    clearError: mutation.reset,
  }
}

/** `GET /me/library/copies/:id` as one query, whoever reads it: one key, one request, one retry rule. */
const ownBookQuery = (entryId: string) =>
  queryOptions({
    queryKey: ownBookQueryKey(entryId),
    queryFn: ({ signal }) => fetchOwnBook(entryId, signal),
    // A 404 is an answer, not a hiccup: retrying it only delays the "not found" page.
    retry: false,
  })

/**
 * The owner's page of one copy: the read and the writes of the copy itself. Mount it only below the
 * session guard: it asks for the signed-in owner's data and has no business running before that.
 */
export function useOwnBook(entryId: string): OwnBook {
  const queryClient = useQueryClient()
  const query = useQuery(ownBookQuery(entryId))

  return {
    state: toState(query),
    retry: () => void query.refetch(),
    edit: useCopySave(entryId),
    availability: useCopySave(entryId),
    refresh: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ownBookQueryKey(entryId) }),
        queryClient.invalidateQueries({ queryKey: copyHistoryQueryKey(entryId) }),
      ])
    },
  }
}

/**
 * Whether a copy is the signed-in person's own. `other` means "not yours" and "could not tell" alike:
 * a link to the owner's page is offered only when this is known.
 */
export type CopyOwnership = 'checking' | 'own' | 'other'

/**
 * Asked through this page's own read, the only answer the web has without the API saying more:
 * `GET /me/library/copies/:id` is 200 for the owner and 404 for anyone else. The same query as
 * `useOwnBook`, so coming from the copy's page the answer is already in the cache. Mount it only below
 * the session guard, as `useOwnBook`.
 */
export function useCopyOwnership(entryId: string): CopyOwnership {
  const query = useQuery(ownBookQuery(entryId))

  // Any failed check — a 404 or not — wins over a 200 cached earlier (the copy's own page, an
  // earlier visit): TanStack keeps that data after a failed re-read, and the owner's links are
  // offered only while the latest answer says the copy is this person's.
  if (query.isError) return 'other'

  return query.data === undefined ? 'checking' : 'own'
}

export type CopyHistoryState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; entries: HistoryEntry[] }

/** `GET /copies/:id/history` for the loan history card and the panel's due date. */
export function useCopyHistory(entryId: string): {
  state: CopyHistoryState
  retry: () => void
} {
  const query = useQuery({
    queryKey: copyHistoryQueryKey(entryId),
    queryFn: ({ signal }) => fetchCopyHistory(entryId, signal),
    retry: false,
    select: (response) => response.entries,
  })

  const state: CopyHistoryState =
    query.data !== undefined
      ? { status: 'ready', entries: query.data }
      : query.isPending
        ? { status: 'loading' }
        : { status: 'error', message: describeError(query.error) }

  return { state, retry: () => void query.refetch() }
}

function toState(query: {
  data: OwnBookResponse | undefined
  error: unknown
  isPending: boolean
}): OwnBookState {
  // A 404 wins even over data on screen: the copy was deleted or is no longer this person's.
  if (query.error instanceof ApiRequestError && query.error.status === 404) {
    return { status: 'not-found', message: query.error.message }
  }

  // Any other failed refresh loses to the data: the person is looking at a real copy.
  if (query.data !== undefined) return { status: 'ready', data: query.data }

  if (query.isPending) return { status: 'loading' }

  return { status: 'error', message: describeError(query.error) }
}
