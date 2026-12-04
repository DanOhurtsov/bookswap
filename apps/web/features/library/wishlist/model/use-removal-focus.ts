'use client'

import { useEffect, useRef, type RefObject } from 'react'

/** A row's heart (`WishlistRows`): the focus looks for the one that took the removed row's place. */
const HEART_SELECTOR = '[data-wishlist-remove]'

interface RemovalFocus {
  /** The list of rows. */
  listRef: RefObject<HTMLUListElement | null>
  /** Where the focus goes when the last row is gone: the empty state's heading. */
  emptyRef: RefObject<HTMLHeadingElement | null>
  /** Runs `remove` and keeps the focus on the list once the row leaves the screen. */
  removeKeepingFocus: (workId: string, index: number, remove: () => void) => void
}

/**
 * The removal is optimistic: the row, and the heart that has the focus, leave the screen at once,
 * and the browser would drop the focus to the page. The focus goes to the heart of the row that took
 * the removed one's place — the next work, or the previous one if it was the last — and to the empty
 * state's heading when nothing is left. Remembering the place and removing are one call, so no caller
 * can do one without the other.
 *
 * `items` are the rows as shown. A removal that does not leave the screen (a second click on a work
 * that is already being removed) is forgotten on the next render instead of stealing the focus later.
 */
export function useRemovalFocus(items: ReadonlyArray<{ workId: string }>): RemovalFocus {
  const listRef = useRef<HTMLUListElement>(null)
  const emptyRef = useRef<HTMLHeadingElement>(null)
  const removed = useRef<{ workId: string; index: number } | null>(null)

  useEffect(() => {
    const last = removed.current

    if (last === null) return
    removed.current = null
    if (items.some((item) => item.workId === last.workId)) return

    const hearts = listRef.current?.querySelectorAll<HTMLElement>(HEART_SELECTOR)
    const next =
      hearts === undefined || hearts.length === 0
        ? undefined
        : hearts[Math.min(last.index, hearts.length - 1)]

    ;(next ?? emptyRef.current)?.focus()
  }, [items])

  return {
    listRef,
    emptyRef,
    removeKeepingFocus: (workId, index, remove) => {
      removed.current = { workId, index }
      remove()
    },
  }
}
