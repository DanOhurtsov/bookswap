'use client'

import Link from 'next/link'
import { HeartIcon } from 'lucide-react'
import type { RefObject } from 'react'
import type { WishlistItem } from '@bookswap/shared'
import { ShelfCover } from '@/components/ShelfCover'
import { wishlistRowView } from '../model/wishlist-view'

type WishlistRowsProps = {
  /** The works in the order they are shown. */
  items: readonly WishlistItem[]
  listRef: RefObject<HTMLUListElement | null>
  /** A newer list is on its way: the rows stay on screen until it comes. */
  isRefreshing: boolean
  onRemove: (workId: string, index: number) => void
}

/**
 * Canvas «Рядок вішліста»: the cover, the title, the authors and the day the work was added, all one
 * link to the work's page; the heart beside it takes the work off the list. `GET /me/wishlist` carries
 * no cover URL, so every cover is the one drawn from the title, in the work's own colours.
 */
export function WishlistRows({ items, listRef, isRefreshing, onRemove }: WishlistRowsProps) {
  return (
    <ul ref={listRef} className="wishlist-rows" aria-busy={isRefreshing}>
      {items.map((item, index) => {
        const row = wishlistRowView(item)
        const titleId = `wishlist-row-${row.workId}`
        const metaId = `${titleId}-meta`

        return (
          <li key={row.workId} className="wishlist-row">
            <Link
              className="wishlist-row__link"
              href={row.href}
              aria-labelledby={titleId}
              aria-describedby={metaId}
            >
              <span className="wishlist-row__cover">
                <ShelfCover
                  bookId={row.workId}
                  url={null}
                  title={row.title}
                  authors={row.authors}
                />
              </span>
              <span className="wishlist-row__text">
                <span id={titleId} className="wishlist-row__title">
                  {row.title}
                </span>
                <span id={metaId} className="wishlist-row__meta">
                  {row.meta}
                </span>
              </span>
            </Link>
            <button
              type="button"
              data-ui="button"
              className="wishlist-row__remove"
              aria-label={row.removeLabel}
              // `useRemovalFocus` finds the hearts by it.
              data-wishlist-remove=""
              onClick={(event) => {
                // The second click of a double click: the row is gone by then, and the next work's
                // heart has moved under the pointer.
                if (event.detail > 1) return
                onRemove(row.workId, index)
              }}
            >
              <HeartIcon aria-hidden="true" fill="currentColor" />
            </button>
          </li>
        )
      })}
    </ul>
  )
}
