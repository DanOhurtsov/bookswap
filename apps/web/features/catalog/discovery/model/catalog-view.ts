import type { CatalogDiscoveryResult, CatalogDiscoveryScope, PublicUser } from '@bookswap/shared'

/** How many friends' avatars a row draws before the count says the rest. */
export const ROW_FRIEND_AVATARS = 3

/** One found work, as a result row and as an overview card draw it. */
export interface CatalogBookView {
  workId: string
  href: string
  title: string
  /** The authors, comma-separated; `''` when the catalog has none. */
  authors: string
  /** «Іван Багряний · 1944»: what is known of the authors and the first year, without empty parts. */
  meta: string
  /**
   * «Доступно видань: N» — the editions that hold a visible copy in this answer, not every edition of
   * the work (the API does not say how many there are). `undefined` when the answer has none.
   */
  editionsLabel: string | undefined
  /** The first cover the listed editions have. */
  coverUrl: string | null
  /** Distinct friends among the owners listed for the work (`relation: FRIEND`). */
  friendCount: number
  friendsLabel: string
  /** The friends whose avatars are drawn, at most `ROW_FRIEND_AVATARS`. */
  friends: readonly PublicUser[]
}

/** The friends among a result's owners, each person once whatever number of copies they hold. */
function friendsOf(result: CatalogDiscoveryResult): PublicUser[] {
  const seen = new Map<string, PublicUser>()

  for (const location of result.locations) {
    if (location.relation === 'FRIEND') seen.set(location.owner.id, location.owner)
  }

  return [...seen.values()]
}

export function catalogBookView(result: CatalogDiscoveryResult): CatalogBookView {
  const { work, authors, editions } = result
  const friends = friendsOf(result)
  const names = authors.map((author) => author.name).join(', ')
  const year = work.firstPubYear === null ? '' : String(work.firstPubYear)

  return {
    workId: work.id,
    href: `/works/${work.id}`,
    title: work.title,
    authors: names,
    meta: [names, year].filter((part) => part !== '').join(' · '),
    editionsLabel:
      editions.length === 0 ? undefined : `Доступно видань: ${String(editions.length)}`,
    coverUrl: editions.find((edition) => edition.coverUrl !== null)?.coverUrl ?? null,
    friendCount: friends.length,
    friendsLabel: friends.length > 0 ? `У друзів: ${String(friends.length)}` : 'Немає в друзів',
    friends: friends.slice(0, ROW_FRIEND_AVATARS),
  }
}

/** «книжка», «книжки», «книжок» — the Ukrainian plural for `count`. */
export function booksWord(count: number): string {
  const last = count % 10
  const lastTwo = count % 100

  if (last === 1 && lastTwo !== 11) return 'книжка'
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return 'книжки'

  return 'книжок'
}

/** The results' live line: the server's exact total, not the length of the page on screen. */
export function foundLabel(total: number): string {
  return `Знайдено: ${String(total)} ${booksWord(total)}`
}

/** The overview's live line under «Показати ще» (canvas C40). */
export function shownLabel(shown: number, total: number): string {
  return shown >= total
    ? `Показано всі ${String(total)} ${booksWord(total)}`
    : `Показано ${String(shown)} з ${String(total)}`
}

/** «Показати ще N»: the next page, or what is left of the total when that is less. */
export function moreLabel(shown: number, total: number, pageSize: number): string {
  return `Показати ще ${String(Math.min(pageSize, Math.max(total - shown, 0)))}`
}

export interface EmptyInput {
  query: string
  page: number
  scope: CatalogDiscoveryScope
}

/**
 * Why the list is empty, in the words of the screen. A search in the circle names its text; the
 * overview and the legacy «Усіх користувачів» keep the sentences they had.
 */
export function emptyText({ query, page, scope }: EmptyInput): string {
  if (page > 1) return 'На цій сторінці книжок немає.'
  if (scope === 'ALL') return 'Серед доступних користувачам примірників нічого не знайшлося.'
  if (query === '') return 'Серед ваших книжок і книжок друзів доступних примірників не знайшлося.'

  return `Серед доступного в друзів нічого не знайдено за «${query}».`
}
