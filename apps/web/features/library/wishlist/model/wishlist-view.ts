import type { WishlistItem } from '@bookswap/shared'

/**
 * Canvas «Wishlist Page upd»: the orders the wishlist offers. `recent` is the default — the newest
 * wish first, as `GET /me/wishlist` returns them. The canvas's «Спершу доступні» needs to know which
 * friends hold each work, and the wishlist contract does not say it.
 */
export const WISHLIST_SORTS = ['recent', 'title'] as const

export type WishlistSort = (typeof WISHLIST_SORTS)[number]

export const WISHLIST_SORT_LABELS: Readonly<Record<WishlistSort, string>> = {
  recent: 'Нещодавно додані',
  title: 'Назва А–Я',
}

const titleCollator = new Intl.Collator('uk', { sensitivity: 'base', numeric: true })

/**
 * The list in the chosen order, never the array it was given. Ties keep the order they came in, so a
 * refresh that changes nothing does not shuffle the rows.
 */
export function sortWishlist(items: readonly WishlistItem[], sort: WishlistSort): WishlistItem[] {
  const sorted = [...items]

  if (sort === 'title') {
    return sorted.sort((one, other) => titleCollator.compare(one.work.title, other.work.title))
  }

  // ISO-8601 in UTC sorts as text: the later wish is the greater string.
  return sorted.sort((one, other) => other.createdAt.localeCompare(one.createdAt))
}

/** «1 книжка у вішлісті», «3 книжки…», «5 книжок…», «11 книжок…», «21 книжка…». */
export function wishlistCountLabel(count: number): string {
  const last = count % 10
  const lastTwo = count % 100
  const word =
    last === 1 && lastTwo !== 11
      ? 'книжка'
      : last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)
        ? 'книжки'
        : 'книжок'

  return `${String(count)} ${word} у вішлісті`
}

/** What a row of the wishlist shows (canvas «Рядок вішліста»), worked out from the item alone. */
export interface WishlistRowView {
  workId: string
  /** The work's page: the whole card is the link. */
  href: string
  title: string
  /** The authors, comma-separated; `''` when the catalog has none. */
  authors: string
  /** «Софія Андрухович · додано 02.10.26»: the parts that are known. */
  meta: string
  /** The heart's name: the button says which work it takes off the list. */
  removeLabel: string
}

export function wishlistRowView(item: WishlistItem): WishlistRowView {
  const authors = item.authors.map((author) => author.name).join(', ')
  const added = `додано ${addedOn(item.createdAt)}`

  return {
    workId: item.workId,
    href: `/works/${item.workId}`,
    title: item.work.title,
    authors,
    meta: authors === '' ? added : `${authors} · ${added}`,
    removeLabel: `Прибрати з вішліста: ${item.work.title}`,
  }
}

/** The canvas's short date, «02.10.26», in the reader's own time zone. */
function addedOn(iso: string): string {
  return new Date(iso).toLocaleDateString('uk-UA', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  })
}
