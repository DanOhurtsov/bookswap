'use client'

import { useSearchParams } from 'next/navigation'
import { useEffect, useMemo } from 'react'
import type { LibraryQueryRequest } from '@bookswap/shared'
import type { LibraryView } from '@/app/lib/use-library'
import {
  libraryHref,
  readLibraryAddress,
  writtenSort,
  type LibraryAddress,
  type ShelfSort,
} from './library-address'

export interface LibraryAddressState {
  view: LibraryView
  /** The applied filters; always empty outside the own view. */
  filters: LibraryQueryRequest
  /** The order of the open shelf (BS-135); `recent` when the address names none. */
  sort: ShelfSort
  /**
   * Opens a view. It replaces the history entry and drops the filters: they belong to the own view.
   * The order stays: it is how the person reads every shelf, not a filter of one.
   */
  selectView: (view: LibraryView) => void
  /** Applies filters in the own view. It adds a history entry, so "back" returns to the previous list. */
  applyFilters: (filters: LibraryQueryRequest) => void
  /** Orders the open shelf. It adds a history entry, as the filters do. */
  selectSort: (sort: ShelfSort) => void
}

/**
 * The open view, the applied filters and the order (BS-135) live in the address, so a refresh, a
 * shared link and "back" all land where the user was. Grid or list does not: it is how this person
 * likes to look, not what they are looking at, so it stays in the browser (`useShelfLayout`).
 *
 * The address is written through the History API, not `router.push`: Next folds those calls into its
 * router and updates `useSearchParams`, while a router navigation would ask the server to render
 * the library page again, with its activation lookup, on every tab.
 */
export function useLibraryAddress(): LibraryAddressState {
  const parameters = useSearchParams()
  const address = useMemo(() => readLibraryAddress(parameters), [parameters])

  // An address that cannot be read is shown as the default view, so the address is corrected to say
  // the same, with `replace`: "back" must not return to the broken one.
  useEffect(() => {
    if (!address.valid) {
      writeAddress({ view: address.view, filters: address.filters, ...orderOf(address) }, 'replace')
    }
  }, [address])

  const order = orderOf(address)

  return {
    view: address.view,
    filters: address.filters,
    sort: address.sort ?? 'recent',
    selectView: (view) => {
      writeAddress({ view, filters: {}, ...order }, 'replace')
    },
    applyFilters: (filters) => {
      writeAddress({ view: 'own', filters, ...order }, 'push')
    },
    selectSort: (sort) => {
      writeAddress(
        { view: address.view, filters: address.filters, ...orderOf({ sort: writtenSort(sort) }) },
        'push',
      )
    },
  }
}

/** The order as an address part: nothing at all for the default, so the address stays canonical. */
function orderOf({
  sort,
}: {
  sort?: LibraryAddress['sort'] | undefined
}): Pick<LibraryAddress, 'sort'> {
  return sort === undefined ? {} : { sort }
}

function writeAddress(address: LibraryAddress, mode: 'push' | 'replace'): void {
  const href = libraryHref(address)

  if (href === `${window.location.pathname}${window.location.search}`) return

  if (mode === 'push') window.history.pushState(null, '', href)
  else window.history.replaceState(null, '', href)
}
