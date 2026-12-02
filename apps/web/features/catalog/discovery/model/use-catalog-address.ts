'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect } from 'react'
import { DEFAULT_SEARCH_PAGE_SIZE, type CatalogDiscoveryScope } from '@bookswap/shared'
import {
  discoveryHref,
  readDiscoveryFilters,
  type DiscoveryFilters,
} from '@/app/lib/discovery-filters'
import { readSearchAddress, type SearchAddress } from '@/app/lib/search-page'

/** What a move to another catalog address changes; the rest of the address stays. */
export interface CatalogTarget {
  q?: string
  page?: number
  pageSize?: SearchAddress['pageSize']
  scope?: CatalogDiscoveryScope
  filters?: Partial<DiscoveryFilters>
}

/**
 * The catalog's state in the address (CONVENTIONS §3.8): `q`, `page`, `pageSize`, `scope` and the
 * filters. Every move but a page link starts again from the first page — a new query, scope, filter or
 * page size names another list.
 *
 * - `push` — a step the person takes (a filter, the scope, Enter, ✕, the scanner): Back returns to
 *   what was shown before.
 * - `replace` — the search typing wrote after its pause, so a word typed letter by letter is one step
 *   of the history, not one per pause; and «Показати ще», which opens more of the same list.
 *
 * An address with a value that is not one (`page=abc`, `availability=NOPE`) is corrected with
 * `replace`, the query and the valid filters kept; nothing is asked for it before that.
 */
export function useCatalogAddress() {
  const router = useRouter()
  const parameters = useSearchParams()
  const address = readSearchAddress(parameters)
  const rawScope = parameters.get('scope')
  const scope: CatalogDiscoveryScope = rawScope === 'ALL' ? 'ALL' : 'CIRCLE'
  const scopeValid = rawScope === null || rawScope === 'CIRCLE' || rawScope === 'ALL'
  const { filters, valid: filtersValid } = readDiscoveryFilters(parameters)
  const valid = address.valid && scopeValid && filtersValid
  const { q } = address

  useEffect(() => {
    if (valid) return

    router.replace(
      discoveryHref(
        { q, page: 1, pageSize: DEFAULT_SEARCH_PAGE_SIZE },
        scopeValid ? scope : 'CIRCLE',
        filters,
      ),
    )
  }, [valid, scopeValid, scope, q, filters, router])

  /** The address `target` names: the first page of another list, unless it names a page. */
  function hrefFor(target: CatalogTarget): string {
    return discoveryHref(
      {
        q: target.q ?? q,
        page: target.page ?? 1,
        pageSize: target.pageSize ?? address.pageSize,
      },
      target.scope ?? scope,
      { ...filters, ...target.filters },
    )
  }

  return {
    query: q,
    page: address.page,
    pageSize: address.pageSize,
    scope,
    filters,
    hrefFor,
    push: (target: CatalogTarget) => {
      router.push(hrefFor(target))
    },
    replace: (target: CatalogTarget) => {
      router.replace(hrefFor(target), { scroll: false })
    },
  }
}

export type CatalogAddress = ReturnType<typeof useCatalogAddress>
