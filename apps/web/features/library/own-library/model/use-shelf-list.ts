'use client'

import { useMemo, useState } from 'react'
import type { ResourceState } from '@/app/lib/use-resource'
import type { ShelfSort } from './library-address'
import {
  SHELF_PAGE_SIZE,
  toShelfListView,
  type ShelfLayout,
  type ShelfListView,
  type SortableGroup,
} from './shelf-view'

type ShelfListOptions = {
  /**
   * Which list this is — the view, its filters and its order. Another list starts again from the
   * first page; a reload of the same one (after an action on a copy) keeps what was opened.
   */
  listKey: string
  sort: ShelfSort
  filtered: boolean
}

export type ShelfList<TGroup> = {
  /** `undefined` until the shelf is read: no count is shown for a list still loading. */
  view: ShelfListView<TGroup> | undefined
  showMore: () => void
}

/**
 * The shelf as the screen shows it: the sorted cards up to the opened page, and «Показати ще». The
 * page belongs to one list, so it is stored with that list's key and simply not used under another
 * one — no reset to remember on every change of tab, filter or order.
 */
export function useShelfList<TGroup extends SortableGroup>(
  state: ResourceState<{ groups: readonly TGroup[] }>,
  { listKey, sort, filtered }: ShelfListOptions,
): ShelfList<TGroup> {
  const [paging, setPaging] = useState({ listKey, limit: SHELF_PAGE_SIZE })
  const limit = paging.listKey === listKey ? paging.limit : SHELF_PAGE_SIZE
  const groups = state.status === 'ready' ? state.data.groups : undefined

  const view = useMemo(
    () => (groups === undefined ? undefined : toShelfListView({ groups, sort, filtered, limit })),
    [groups, sort, filtered, limit],
  )

  return {
    view,
    showMore: () => {
      setPaging({ listKey, limit: limit + SHELF_PAGE_SIZE })
    },
  }
}

const LAYOUT_KEY = 'bookswap.library.layout'

function storedLayout(): ShelfLayout {
  try {
    return window.localStorage.getItem(LAYOUT_KEY) === 'list' ? 'list' : 'grid'
  } catch {
    // Storage can be blocked or absent (a private window, a preview): the grid is the default.
    return 'grid'
  }
}

/**
 * Grid or list: the person's own preference (canvas: «Вибір вигляду зберігається між сесіями»), kept
 * in this browser only. It is not in the address — a shared link shows the same books, drawn the way
 * the reader likes. The shelf renders only after the session check, never on the server, so the
 * first read of the storage is already in the browser.
 */
export function useShelfLayout(): [ShelfLayout, (layout: ShelfLayout) => void] {
  const [layout, setLayout] = useState<ShelfLayout>(storedLayout)

  return [
    layout,
    (next) => {
      setLayout(next)
      try {
        window.localStorage.setItem(LAYOUT_KEY, next)
      } catch {
        // Not remembered, still switched.
      }
    },
  ]
}
