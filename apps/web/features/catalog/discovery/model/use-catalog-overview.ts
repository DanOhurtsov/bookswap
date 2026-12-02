'use client'

import { skipToken, useQueries, useQueryClient } from '@tanstack/react-query'
import type { CatalogDiscoveryResponse, CatalogDiscoveryResult } from '@bookswap/shared'
import { describeError } from '@/app/lib/api'
import {
  discoveryEnabled,
  discoveryNextPage,
  discoveryPageQuery,
  discoverySearchKeyOf,
  type CatalogDiscoverySearch,
} from '@/app/lib/use-catalog'
import { usePagesAhead } from '@/app/lib/use-pages-ahead'

/** One page of the overview as the cache holds it. */
export interface OverviewPage {
  status: 'pending' | 'error' | 'success'
  data: CatalogDiscoveryResponse | undefined
  error: unknown
}

/** What follows the cards: more to open, a page on its way, a page that failed, or the end. */
export type OverviewTail =
  | { kind: 'more' }
  | { kind: 'loading' }
  | { kind: 'failed'; page: number; message: string }
  | { kind: 'end' }

export type CatalogOverviewState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; results: CatalogDiscoveryResult[]; total: number; tail: OverviewTail }

/**
 * The opened pages, in order, as one list: the cards of every answered page up to the first that has
 * not answered, and then what that page is doing. The first page decides the whole state — before it
 * answers there is nothing to show, and its failure is the overview's own.
 *
 * A work is listed once. Pages are read minutes apart (the cache keeps them), and a book added in
 * between moves the later pages by one: the work it pushes over the edge would come twice.
 *
 * More is offered only where a next page can be asked for: `discoveryNextPage` knows that the server
 * stops at `SEARCH_MAX_PAGE`, so its `hasMore` there leads nowhere — the cards stay, the button goes,
 * and the count still says how many of the total are shown.
 */
export function overviewStateOf(pages: readonly OverviewPage[]): CatalogOverviewState {
  const [first] = pages

  if (first === undefined || first.status === 'pending') return { status: 'loading' }
  if (first.data === undefined) return { status: 'error', message: describeError(first.error) }

  const results: CatalogDiscoveryResult[] = []
  const listed = new Set<string>()
  let last: CatalogDiscoveryResponse = first.data

  for (const [index, page] of pages.entries()) {
    // A page read before keeps its cards while it is read again, as the results' `refresh` does.
    if (page.data === undefined) {
      const tail: OverviewTail =
        page.status === 'error'
          ? { kind: 'failed', page: index + 1, message: describeError(page.error) }
          : { kind: 'loading' }

      return { status: 'ready', results, total: first.data.total, tail }
    }

    for (const result of page.data.results) {
      if (listed.has(result.work.id)) continue
      listed.add(result.work.id)
      results.push(result)
    }
    last = page.data
  }

  return {
    status: 'ready',
    results,
    total: first.data.total,
    // Every opened page answered: the last of them is page `pages.length`.
    tail: discoveryNextPage(pages.length, last) === 'NONE' ? { kind: 'end' } : { kind: 'more' },
  }
}

/**
 * The overview of the circle (no query): pages 1 to `pages` of the alphabetical list, shown as one
 * grid, so «Показати ще» opens the next page under the cards already there. Each page is the same
 * cached query `/catalog` pages through — and the two after the last one are loaded ahead, so opening
 * one costs no wait.
 */
export function useCatalogOverview(search: CatalogDiscoverySearch, pages: number) {
  const queryClient = useQueryClient()
  const enabled = discoveryEnabled(search)
  const numbers = Array.from({ length: pages }, (_, index) => index + 1)
  const queries = useQueries({
    queries: numbers.map((page) => {
      const options = discoveryPageQuery(search, page)

      return { ...options, queryFn: enabled ? options.queryFn : skipToken }
    }),
  })
  const lastPage = queries.at(-1)

  usePagesAhead({
    search: enabled ? discoverySearchKeyOf(search) : undefined,
    page: pages,
    ready: lastPage?.status === 'success',
    next: discoveryNextPage(pages, lastPage?.data),
    load: async (target) =>
      discoveryNextPage(target, await queryClient.fetchQuery(discoveryPageQuery(search, target))),
  })

  return {
    state: overviewStateOf(queries),
    /** Asks the failed page again; the pages before it stay on screen. */
    retryPage: (page: number) =>
      queryClient.refetchQueries({ queryKey: discoveryPageQuery(search, page).queryKey }),
    /** The overview from scratch: `loading` until its first page answers. */
    searchAgain: () => queryClient.resetQueries({ queryKey: discoverySearchKeyOf(search) }),
  }
}
