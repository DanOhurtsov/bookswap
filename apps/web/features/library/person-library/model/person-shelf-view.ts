import type { VisibleCopy, VisibleLibraryGroup, ViewerLoan } from '@bookswap/shared'
import { shortDate } from '@/components/Friends/friends-view'
import { borrowerLoanHref } from '@/features/loans'

/**
 * BS-154, «Профіль друга»: the shelf as the canvas draws it — one book per edition with its
 * availability and one action — decided without React. What the viewer may see and ask for is the
 * server's (`canRequest`, `myActiveLoan`); this only arranges it.
 */

export const SHELF_FILTERS = ['all', 'free', 'wishlist'] as const

export type ShelfFilter = (typeof SHELF_FILTERS)[number]

export const SHELF_FILTER_LABELS: Readonly<Record<ShelfFilter, string>> = {
  all: 'Усі',
  free: 'Вільні зараз',
  wishlist: 'З вашого вішліста',
}

/** Books shown before «Показати всі»: two rows of the desktop grid. */
export const SHELF_PREVIEW = 8

/** The dot and line under a book: free, free and wished for, or not at home. */
export interface ShelfAvailability {
  tone: 'free' | 'wish' | 'out'
  text: string
  /** The phone's narrower line. */
  short: string
}

export type ShelfAction =
  /** «Попросити» the copy the server lets this viewer ask for. */
  | { kind: 'request'; copy: VisibleCopy }
  /** The viewer's own open loan on it: a link to that loan, never a second request (§5.1). */
  | { kind: 'mine'; label: string; href: string }
  | { kind: 'unavailable' }

export interface ShelfBook {
  key: string
  workId: string
  title: string
  authors: string
  coverUrl: string | null
  inWishlist: boolean
  /** A copy is at home and not reserved: what «Вільні зараз» means. */
  isFree: boolean
  availability: ShelfAvailability
  action: ShelfAction
}

const MY_LOAN_LABELS: Readonly<Record<ViewerLoan['status'], string>> = {
  REQUESTED: 'Запит надіслано',
  APPROVED: 'Домовлено — заберіть',
  PENDING_CONFIRMATION: 'Підтвердьте позику',
  HANDED_OVER: 'Книжка у вас',
}

/**
 * The order matters, as on the old shelf: **the viewer's own loan first**, `canRequest` after. After a
 * sent request the copy is still `AVAILABLE`, and deciding by status would offer «Попросити» twice.
 */
function actionOf(copies: readonly VisibleCopy[]): ShelfAction {
  const mine = copies.find((copy) => copy.myActiveLoan !== null)?.myActiveLoan

  if (mine !== undefined && mine !== null) {
    return { kind: 'mine', label: MY_LOAN_LABELS[mine.status], href: borrowerLoanHref(mine.id) }
  }

  const requestable = copies.find((copy) => copy.canRequest)

  return requestable === undefined
    ? { kind: 'unavailable' }
    : { kind: 'request', copy: requestable }
}

function availabilityOf(copies: readonly VisibleCopy[], inWishlist: boolean): ShelfAvailability {
  if (copies.some(isFree)) {
    return inWishlist
      ? { tone: 'wish', text: 'Вільна · є у вашому вішлісті', short: 'Вільна · у вішлісті' }
      : { tone: 'free', text: 'Вільна', short: 'Вільна' }
  }

  // §6.5: the expected return date, if the owner set one — the earliest of the copies.
  const dates = copies
    .map((copy) => copy.expectedReturnAt)
    .filter((date) => date !== null)
    .sort()
  const [first] = dates

  if (first === undefined) return { tone: 'out', text: 'Зараз недоступна', short: 'Недоступна' }

  const day = shortDate(first)

  return { tone: 'out', text: `Позичена до ${day}`, short: `До ${day}` }
}

function isFree(copy: VisibleCopy): boolean {
  return copy.isHome && copy.status === 'AVAILABLE'
}

export function shelfBooks(groups: readonly VisibleLibraryGroup[]): ShelfBook[] {
  return groups.map((group) => ({
    key: group.edition.id,
    workId: group.work.id,
    title: group.work.title,
    authors: group.authors.map((author) => author.name).join(', '),
    coverUrl: group.edition.coverUrl,
    inWishlist: group.inWishlist,
    isFree: group.copies.some(isFree),
    availability: availabilityOf(group.copies, group.inWishlist),
    action: actionOf(group.copies),
  }))
}

function fold(text: string): string {
  return text.trim().toLocaleLowerCase('uk-UA')
}

/** The search («Назва або автор») and the chip together: both narrow the same list. */
export function filterShelf(
  books: readonly ShelfBook[],
  query: string,
  filter: ShelfFilter,
): ShelfBook[] {
  const term = fold(query)

  return books.filter(
    (book) =>
      (filter === 'all' || (filter === 'free' ? book.isFree : book.inWishlist)) &&
      (term === '' || `${fold(book.title)} ${fold(book.authors)}`.includes(term)),
  )
}

/**
 * The profile's counters from the shelf the viewer actually sees: «книжок у бібліотеці» counts copies
 * — the same number as the friends list card (`bookCount`) — and «можна попросити зараз» the copies
 * the server lets this viewer ask for.
 */
export function shelfCounts(groups: readonly VisibleLibraryGroup[]): {
  copies: number
  requestable: number
} {
  const copies = groups.flatMap((group) => group.copies)

  return { copies: copies.length, requestable: copies.filter((copy) => copy.canRequest).length }
}
