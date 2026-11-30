import type { BorrowedCopy, Edition, LibraryQueryRequest, OwnCopy } from '@bookswap/shared'
import type { LibraryView } from '@/app/lib/use-library'
import type { ShelfSort } from './library-address'

/**
 * BS-135: what a shelf of «Моя бібліотека» shows, decided apart from how it is drawn — the order,
 * the slice «Показати ще» opens, the counts and the line under each book.
 *
 * Every count here is a count of cards: one card is one edition the person has, however many copies
 * of it (§3, «Шантарам ×3» is one card). The API returns the whole shelf in one answer, so each count
 * is the true total of what was read, and the order and the slice are applied to all of it.
 */

/** How many cards a shelf opens with, and how many more each «Показати ще» adds (canvas: 24). */
export const SHELF_PAGE_SIZE = 24

/** How a shelf is drawn: the same cards in a grid of covers or in rows. */
export type ShelfLayout = 'grid' | 'list'

export const SORT_LABELS: Readonly<Record<ShelfSort, string>> = {
  recent: 'Нещодавно додані',
  title: 'Назва А–Я',
  author: 'Автор А–Я',
}

/**
 * The orders a view can offer. A borrowed copy carries no date — the API does not say when it was
 * added or arrived — so «Нещодавно додані» would be the title order under another name there.
 */
export function sortsFor(view: LibraryView): readonly ShelfSort[] {
  return view === 'borrowed' ? ['title', 'author'] : ['recent', 'title', 'author']
}

/** The order the view is actually in: an order it cannot offer falls back to the title. */
export function effectiveSort(view: LibraryView, sort: ShelfSort): ShelfSort {
  return sortsFor(view).includes(sort) ? sort : 'title'
}

export type SortableGroup = {
  edition: { id: string }
  work: { title: string }
  authors: readonly { name: string }[]
  /** Own copies carry `createdAt`; borrowed ones do not, and are never sorted by it. */
  copies: readonly object[]
}

const byTitle = (one: SortableGroup, other: SortableGroup): number =>
  one.work.title.localeCompare(other.work.title, 'uk')

/** The newest copy of the card: adding a second copy brings the edition up again. */
function addedAt(group: SortableGroup): string {
  return group.copies.reduce<string>((latest, copy) => {
    const created = 'createdAt' in copy && typeof copy.createdAt === 'string' ? copy.createdAt : ''

    return created > latest ? created : latest
  }, '')
}

/**
 * The groups in the chosen order, ties by title. The API sends them by title, and the sort is
 * stable, so equal titles keep its edition order. A book without an author goes after the rest
 * in the author order rather than first under an empty name.
 */
export function sortGroups<TGroup extends SortableGroup>(
  groups: readonly TGroup[],
  sort: ShelfSort,
): TGroup[] {
  const compare: Record<ShelfSort, (one: TGroup, other: TGroup) => number> = {
    title: byTitle,
    // ISO timestamps of one format compare as strings.
    recent: (one, other) => addedAt(other).localeCompare(addedAt(one)) || byTitle(one, other),
    author: (one, other) => {
      const first = one.authors[0]?.name
      const second = other.authors[0]?.name

      if (first === undefined || second === undefined) {
        return Number(first === undefined) - Number(second === undefined) || byTitle(one, other)
      }

      return first.localeCompare(second, 'uk') || byTitle(one, other)
    },
  }

  return [...groups].sort(compare[sort])
}

// --- Where a book is ------------------------------------------------------------------------------

/** The kind of place, for its dot and colour; the text alone already says it. */
export type PlaceTone = 'home' | 'requested' | 'out' | 'muted'

export type ShelfPlace = { text: string; tone: PlaceTone }

type OwnCopyState = Pick<
  OwnCopy,
  'isHome' | 'status' | 'holder' | 'activeLoan' | 'pendingRequestCount'
>

/**
 * Where one of my copies is and what is waiting on it, in one line. Away comes first: a book that is
 * not here answers "where" before anything else. A guest holder (Stage 10) has no name in the
 * owner's projection yet, so it is only «Не вдома». A name is never put after a preposition
 * («у Андрій»): Ukrainian would decline it, and a display name cannot be declined safely.
 *
 * No due date and no «прострочено»: `OwnCopy` does not carry the loan's term.
 */
export function ownCopyPlace(copy: OwnCopyState): ShelfPlace {
  if (!copy.isHome) {
    return {
      text: copy.holder === null ? 'Не вдома' : `Тримає: ${copy.holder.displayName}`,
      tone: 'out',
    }
  }

  if (copy.status === 'RESERVED') {
    return {
      text:
        copy.activeLoan === null
          ? 'Домовлено про передачу'
          : `Домовлено: ${copy.activeLoan.counterpart.displayName}`,
      tone: 'out',
    }
  }

  if (copy.status === 'UNAVAILABLE') return { text: 'Тимчасово не даю', tone: 'muted' }

  if (copy.pendingRequestCount === 1) return { text: 'Вдома · є запит', tone: 'requested' }

  if (copy.pendingRequestCount > 1) {
    return { text: `Вдома · запитів: ${String(copy.pendingRequestCount)}`, tone: 'requested' }
  }

  return { text: 'Вдома', tone: 'home' }
}

/** An archived copy: the archive's reason and date are not in the contract, so only the fact. */
export const ARCHIVED_PLACE: ShelfPlace = { text: 'В архіві', tone: 'muted' }

/** Someone else's copy that is with me: whose it is. Its term is not in the contract either. */
export function borrowedCopyPlace(copy: Pick<BorrowedCopy, 'owner'>): ShelfPlace {
  return { text: `Власник: ${copy.owner.displayName}`, tone: 'out' }
}

/**
 * The line of a whole card. One copy — its own place. Several in the same place — that place, once.
 * Otherwise how many are home and how many away (§6.4, «2 вдома, 1 не вдома»).
 */
export function groupPlace(
  places: readonly ShelfPlace[],
  counts: { home: number; out: number },
): ShelfPlace {
  const [first] = places

  if (first === undefined) return { text: '', tone: 'muted' }

  if (places.every((place) => place.text === first.text)) return first

  return {
    text: `${String(counts.home)} вдома · ${String(counts.out)} не вдома`,
    tone: counts.home > 0 ? 'home' : 'out',
  }
}

/** The edition's own line, so two editions of one work are told apart: publisher and year. */
export function editionSummary(edition: Pick<Edition, 'publisher' | 'year'>): string {
  return [edition.publisher, edition.year === null ? null : String(edition.year)]
    .filter((part): part is string => part !== null && part !== '')
    .join(' · ')
}

// --- The list as a whole ----------------------------------------------------------------------------

/** «1 книжка», «3 книжки», «5 книжок», «11 книжок», «21 книжка». */
export function pluralBooks(count: number): string {
  const last = count % 10
  const lastTwo = count % 100
  const word =
    last === 1 && lastTwo !== 11
      ? 'книжка'
      : last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)
        ? 'книжки'
        : 'книжок'

  return `${String(count)} ${word}`
}

export type ShelfListView<TGroup> = {
  /** The cards on screen: the first `limit` of the sorted shelf. */
  shown: TGroup[]
  total: number
  /** How many cards the next «Показати ще» adds; `0` — everything is shown. */
  nextPage: number
  /** The line above the cards. */
  resultLabel: string
  /** Why there is no card: the shelf is empty, or the filters left nothing. `null` — there are cards. */
  empty: 'shelf' | 'results' | null
  /** The open tab's badge: the whole shelf, so only while no filter narrows it. */
  tabCount: number | undefined
}

type ShelfListInput<TGroup> = {
  groups: readonly TGroup[]
  sort: ShelfSort
  /** A filter narrowed what the API returned: its count is not the shelf's. */
  filtered: boolean
  limit: number
}

export function toShelfListView<TGroup extends SortableGroup>({
  groups,
  sort,
  filtered,
  limit,
}: ShelfListInput<TGroup>): ShelfListView<TGroup> {
  const sorted = sortGroups(groups, sort)
  const shown = sorted.slice(0, limit)
  const total = sorted.length

  return {
    shown,
    total,
    nextPage: Math.min(SHELF_PAGE_SIZE, total - shown.length),
    resultLabel: filtered
      ? `Знайдено: ${pluralBooks(total)}`
      : shown.length < total
        ? `Показано ${String(shown.length)} з ${pluralBooks(total)}`
        : pluralBooks(total),
    empty: total > 0 ? null : filtered ? 'results' : 'shelf',
    tabCount: filtered ? undefined : total,
  }
}

/** The own view's filters narrow the shelf; the other views have none. */
export function isFiltered(filters: LibraryQueryRequest): boolean {
  return filters.q !== undefined || filters.status !== undefined || filters.lang !== undefined
}

export function noResultsText(filters: LibraryQueryRequest): string {
  return filters.q === undefined
    ? 'Немає книжок із вибраними фільтрами.'
    : `Немає книжок за запитом «${filters.q}». Перевірте написання або шукайте за автором.`
}

/** What an empty shelf says, per view (canvas «Порожні стани»). */
export const EMPTY_SHELVES: Readonly<Record<LibraryView, { title: string; text: string }>> = {
  own: {
    title: 'Полиця порожня',
    text: 'Додайте книжки, якими готові ділитися з друзями. Можна вручну, за ISBN, скануванням або імпортом із CSV.',
  },
  out: {
    title: 'Усі ваші книжки вдома',
    text: 'Тут з’являться ваші книжки, які зараз у друзів або в гостей.',
  },
  borrowed: {
    title: 'Чужих книжок у вас немає',
    text: 'Книжки, які ви позичили в друзів, з’являться тут.',
  },
  archive: {
    title: 'Архів порожній',
    text: 'Сюди потрапляють книжки, яких більше немає на полиці: подаровані, продані або втрачені.',
  },
}
