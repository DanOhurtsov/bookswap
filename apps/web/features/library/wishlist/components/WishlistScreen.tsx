'use client'

import Link from 'next/link'
import { PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { AuthorLine } from '@/components/BookParts'
import { FormStatus } from '@/components/Form/FormStatus'
import { useGuestRedirect } from '@/app/lib/use-login-redirect'
import { useSession } from '@/app/lib/use-session'
import { useWishlist, type WishlistController } from '@/app/lib/use-wishlist'
import { LibrarySectionPage } from '@/features/library/sections/index.client'
import { sortWishlist, wishlistCountLabel, type WishlistSort } from '../model/wishlist-view'
import { WishlistSortSelect } from './WishlistSortSelect'

/**
 * §6.5 і §8, підетап 7f; canvas «Wishlist Page upd». The wishlist is a section of «Моя бібліотека»:
 * the shared frame, «Додати у вішліст» beside the title, the order and the count, then the works.
 * The optimistic removal and its rollback live in `useWishlist`; this screen only draws.
 *
 * Every state is inside `.canvas-theme`, the waiting ones too, as on the shelf: the canvas palette
 * is chosen by that class, so the page never changes colour as it loads.
 */
export function WishlistScreen() {
  return (
    <div className="canvas-theme library-screen">
      <WishlistSession />
    </div>
  )
}

function WishlistSession() {
  const { state: session } = useSession()
  // Read at once, beside the session check, as the page always did: the list needs no user id, and
  // waiting for the session first would put one request after the other.
  const wishlist = useWishlist()

  useGuestRedirect(session.status)

  if (session.status === 'loading') {
    return (
      <LibrarySectionPage>
        <p className="status status--pending">Перевіряю сесію…</p>
      </LibrarySectionPage>
    )
  }

  if (session.status === 'error') {
    return (
      <LibrarySectionPage>
        <FormStatus error={new Error(session.message)} />
      </LibrarySectionPage>
    )
  }

  if (session.status !== 'authenticated') {
    return (
      <LibrarySectionPage>
        <p className="status status--pending">Потрібен вхід. Переадресовую…</p>
      </LibrarySectionPage>
    )
  }

  return <WishlistContent wishlist={wishlist} />
}

/** The order lives here, above the list's states, so a reload does not reset it. */
function WishlistContent({ wishlist }: { wishlist: WishlistController }) {
  const [sort, setSort] = useState<WishlistSort>('recent')

  return (
    <LibrarySectionPage actions={<WishlistActions />}>
      {wishlist.items === undefined ? (
        <WishlistFirstRead wishlist={wishlist} />
      ) : (
        <>
          {wishlist.items.length > 0 && (
            <div className="wishlist-toolbar">
              <WishlistSortSelect sort={sort} onSort={setSort} />
              <p className="shelf-result wishlist-toolbar__count" aria-live="polite">
                {wishlistCountLabel(wishlist.items.length)}
              </p>
            </div>
          )}

          {wishlist.refreshing && <p className="status status--pending">Оновлюю…</p>}

          {wishlist.backgroundErrorMessage !== undefined && (
            <FormStatus
              error={new Error(`Не вдалося оновити: ${wishlist.backgroundErrorMessage}`)}
            />
          )}

          <FormStatus error={wishlist.actionError} />

          {wishlist.items.length === 0 ? (
            <p className="empty">
              Тут поки порожньо. Додайте твір кнопкою «Додати у вішлист» на сторінці книжки.
            </p>
          ) : (
            <ul className="books">
              {sortWishlist(wishlist.items, sort).map((item) => (
                <li className="book" key={item.workId}>
                  <Link className="book__title" href={`/works/${item.workId}`}>
                    {item.work.title}
                  </Link>
                  <AuthorLine authors={item.authors} />

                  <div className="person__actions">
                    <button
                      type="button"
                      className="button--danger"
                      disabled={wishlist.isPending(item.workId)}
                      onClick={() => {
                        void wishlist.remove(item.workId)
                      }}
                    >
                      {wishlist.isPending(item.workId) ? 'Прибираю…' : 'Прибрати'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </LibrarySectionPage>
  )
}

/** Before the first answer: the wait, or the failure that left nothing to show. */
function WishlistFirstRead({ wishlist }: { wishlist: WishlistController }) {
  if (wishlist.state.status === 'error') {
    return <FormStatus error={new Error(wishlist.state.message)} />
  }

  return <p className="status status--pending">Завантажую…</p>
}

/** The canvas puts «Додати у вішліст» beside the title: wishes are made from the catalog. */
function WishlistActions() {
  return (
    <div className="library-actions">
      <Link href="/catalog" className="library-button library-button--primary">
        <PlusIcon aria-hidden="true" />
        Додати у вішліст
      </Link>
    </div>
  )
}
