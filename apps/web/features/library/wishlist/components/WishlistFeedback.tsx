'use client'

import Link from 'next/link'
import { CircleAlertIcon, HeartIcon } from 'lucide-react'
import type { RefObject } from 'react'

const SKELETON_ROWS = ['skeleton-1', 'skeleton-2', 'skeleton-3', 'skeleton-4'] as const

/** Canvas «Вішліст — стани», loading: four rows drawn where the works will be. */
export function WishlistSkeleton() {
  return (
    <>
      <p className="sr-only" role="status">
        Завантажую вішліст…
      </p>
      <ul className="wishlist-rows" aria-hidden="true">
        {SKELETON_ROWS.map((key) => (
          <li key={key} className="wishlist-row">
            <span className="wishlist-row__cover wishlist-skeleton__cover shelf-skeleton" />
            <span className="wishlist-row__text">
              <span className="shelf-skeleton wishlist-skeleton__title" />
              <span className="shelf-skeleton wishlist-skeleton__line" />
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}

type WishlistLoadErrorProps = {
  message: string
  onRetry: () => void
}

/** The first read failed and there is nothing to show. Nothing is read again on its own. */
export function WishlistLoadError({ message, onRetry }: WishlistLoadErrorProps) {
  return (
    <div className="shelf-notice shelf-notice--error wishlist-notice" role="alert">
      <span className="shelf-notice__icon" aria-hidden="true">
        <CircleAlertIcon />
      </span>
      <h3 className="shelf-notice__title">Не вдалося завантажити вішліст</h3>
      <p className="shelf-notice__text">Перевірте з’єднання і спробуйте ще раз.</p>
      <p className="shelf-notice__text">{message}</p>
      <button type="button" data-ui="button" className="library-button" onClick={onRetry}>
        Спробувати ще раз
      </button>
    </div>
  )
}

type WishlistEmptyProps = {
  /** The heading takes the focus when the last work is removed (`useRemovalFocus`). */
  headingRef: RefObject<HTMLHeadingElement | null>
}

/**
 * Canvas «Вішліст порожній». Works are added on their own pages, so the way in is the catalog. The
 * canvas's «Повідомимо, щойно вони з’являться в друзів» is left out: no such notification exists.
 */
export function WishlistEmpty({ headingRef }: WishlistEmptyProps) {
  return (
    <div className="shelf-notice wishlist-notice">
      <span className="shelf-notice__icon shelf-notice__icon--accent" aria-hidden="true">
        <HeartIcon />
      </span>
      <h3 ref={headingRef} className="shelf-notice__title" tabIndex={-1}>
        Вішліст порожній
      </h3>
      <p className="shelf-notice__text">Додавайте книжки зі сторінки твору кнопкою «У вішліст».</p>
      <Link href="/catalog" className="library-button library-button--primary">
        Перейти до каталогу
      </Link>
    </div>
  )
}
