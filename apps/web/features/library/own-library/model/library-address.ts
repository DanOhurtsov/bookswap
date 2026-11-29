import { libraryQueryRequestSchema, type LibraryQueryRequest } from '@bookswap/shared'
import type { LibraryView } from '@/app/lib/use-library'

/**
 * BS-135: the order of a shelf. `recent` is the default and is never written: an address without
 * `sort` is the newest first. The shelf is sorted in the browser — the API returns all of it, ordered
 * by title — so the order is the same whatever the view and the filters.
 */
export const SHELF_SORTS = ['recent', 'title', 'author'] as const

export type ShelfSort = (typeof SHELF_SORTS)[number]

/** The sorts an address can spell out: everything but the default. */
type WrittenSort = Exclude<ShelfSort, 'recent'>

/**
 * What the address of `/library` says: which view is open, in the own view the filters, and in every
 * view the order. `?view=archive` is also a direct link from the add-book results to the restore
 * scenario.
 */
export interface LibraryAddress {
  view: LibraryView
  filters: LibraryQueryRequest
  /** Left out — the default order, `recent`. */
  sort?: WrittenSort
}

export const LIBRARY_PATH = '/library'

/**
 * The owner's page of one copy: `/library/:copyId`. It is the id of the `Copy`, never of the edition
 * or the work: a shelf card groups the owner's copies of one edition, and each of them has its own
 * page (its own note, its own state).
 */
export function libraryBookHref(copyId: string): string {
  return `${LIBRARY_PATH}/${encodeURIComponent(copyId)}`
}

const LIBRARY_VIEWS: readonly LibraryView[] = ['own', 'out', 'borrowed', 'archive']

/** The filters that live in the address: the same names as the API takes them under. */
const FILTER_KEYS = ['status', 'lang', 'q'] as const

const filtersSchema = libraryQueryRequestSchema.pick({ status: true, lang: true, q: true })

export function isLibraryView(value: string): value is LibraryView {
  return (LIBRARY_VIEWS as readonly string[]).includes(value)
}

function isWrittenSort(value: string): value is WrittenSort {
  return value !== 'recent' && (SHELF_SORTS as readonly string[]).includes(value)
}

/** `recent` is what no `sort` means, so it is not written: one order, one address. */
export function writtenSort(sort: ShelfSort): WrittenSort | undefined {
  return sort === 'recent' ? undefined : sort
}

/**
 * The address's `sort`, read on its own: an unknown order drops only the order, not the view or the
 * filters next to it. `?sort=recent` is unreadable too — it is the default, spelt out.
 */
function readSort(parameters: URLSearchParams): { sort?: WrittenSort; valid: boolean } {
  const raw = parameters.get('sort')

  if (raw === null) return { valid: true }

  return isWrittenSort(raw) ? { sort: raw, valid: true } : { valid: false }
}

/**
 * The address as the screen reads it. Nothing in the address is an error: a missing `view` is the own
 * view, and anything unreadable falls back to the default and is reported through `valid: false`, so
 * the screen can correct the address instead of showing one thing under another.
 *
 * Only the own view has filters; in the other views they are not read. The order belongs to every
 * view.
 */
export function readLibraryAddress(
  parameters: URLSearchParams,
): LibraryAddress & { valid: boolean } {
  const rawView = parameters.get('view') ?? ''

  if (rawView !== '' && !isLibraryView(rawView)) return { view: 'own', filters: {}, valid: false }

  const view: LibraryView = isLibraryView(rawView) ? rawView : 'own'
  const { sort, valid: sortValid } = readSort(parameters)
  const order = sort === undefined ? {} : { sort }

  if (view !== 'own') return { view, filters: {}, ...order, valid: sortValid }

  const parsed = filtersSchema.safeParse({
    status: parameters.get('status') ?? undefined,
    lang: parameters.get('lang') ?? undefined,
    q: parameters.get('q') ?? undefined,
  })

  return parsed.success
    ? { view, filters: parsed.data, ...order, valid: sortValid }
    : { view, filters: {}, ...order, valid: false }
}

/** The filters on their own, as a string: equal filters give equal keys. */
export function filtersKey(filters: LibraryQueryRequest): string {
  const parameters = new URLSearchParams()

  for (const key of FILTER_KEYS) {
    const value = filters[key]

    if (value !== undefined) parameters.set(key, value)
  }

  return parameters.toString()
}

/**
 * The canonical address: the own view without filters, in the default order, is `/library` with
 * nothing after it.
 */
export function libraryHref({ view, filters, sort }: LibraryAddress): string {
  const parameters = new URLSearchParams(view === 'own' ? filtersKey(filters) : { view })

  if (sort !== undefined) parameters.set('sort', sort)

  const query = parameters.toString()

  return query === '' ? LIBRARY_PATH : `${LIBRARY_PATH}?${query}`
}
