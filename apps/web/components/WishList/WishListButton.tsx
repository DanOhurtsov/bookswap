'use client'

import type { Work, WorkAuthor } from '@bookswap/shared'
import { FormStatus } from '@/components/Form/FormStatus'
import { WishlistController } from '@/app/lib/use-wishlist'

/**
 * Кнопка додати/прибрати твір із вішлиста (Етап 7f, DoD).
 *
 * Оптимістичне оновлення й відкат живуть у `useWishlist` — тут лише напис і
 * клік, щоб ту саму логіку без копіювання підключити й до рядка на сторінці
 * вішлиста.
 *
 * Поки перший `GET /me/wishlist` не приїхав, `wishlist.items` — `undefined`:
 * кнопка не малюється взагалі, а не в невизначеному стані «додати чи
 * прибрати» — членства ще просто не виднa
 */
export function WishlistButton({
  work,
  authors,
  wishlist,
}: {
  work: Work
  authors: WorkAuthor[]
  wishlist: WishlistController
}) {
  if (wishlist.items === undefined) return null

  const member = wishlist.isMember(work.id)
  const busy = wishlist.isPending(work.id)

  // `member` уже відображає ОПТИМІСТИЧНУ ціль mutation, що летить: `busy &&
  // member` — саме той момент, коли рядок щойно з'явився в списку, тобто
  // додається; `busy && !member` — щойно зник, тобто прибирається.
  //
  // Canvas «Work Page upd»: a toggle, «У вішліст» / «У вішлісті», pressed while the work is in the
  // wishlist. The words of a save in flight stay, so a slow answer is not read as a settled state.
  return (
    <div className="wishlist-toggle">
      <button
        type="button"
        className="work-button work-button--secondary wishlist-toggle__button"
        aria-pressed={member}
        disabled={busy}
        onClick={() => {
          void (member ? wishlist.remove(work.id) : wishlist.add(work, authors))
        }}
      >
        <HeartIcon />
        {busy ? (member ? 'Додаю…' : 'Прибираю…') : member ? 'У вішлісті' : 'У вішліст'}
      </button>
      <FormStatus error={wishlist.actionError} />
    </div>
  )
}

function HeartIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />
    </svg>
  )
}
