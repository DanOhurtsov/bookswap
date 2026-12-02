import type { Edition, Translation, Work } from '@bookswap/shared'
import { EDITION_FORMAT_LABELS } from '@/app/lib/labels'
import { languageName } from '@/app/lib/language-names'

/**
 * What the work page says (canvas «Work Page upd»), decided here: the components render these values.
 * Friends' counts come from `/works/:id/holders`; until it answers (or when it fails) they are
 * `undefined` and the rows say nothing about friends — never «Немає в друзів» from missing data.
 */

const PLURALS = new Intl.PluralRules('uk-UA')

/** Ukrainian plural forms: one (1, 21), few (2–4, 22–24), many (0, 5–20, 25…). */
function counted(count: number, [one, few, many]: readonly [string, string, string]): string {
  const form = PLURALS.select(count)
  const word = form === 'one' ? one : form === 'few' ? few : many

  return `${String(count)} ${word}`
}

const EDITIONS_WORDS = ['видання', 'видання', 'видань'] as const
const TRANSLATIONS_WORDS = ['переклад', 'переклади', 'перекладів'] as const

/** A description longer than this is folded under «Читати далі». */
export const DESCRIPTION_FOLD_LENGTH = 320

export const editionsCount = (count: number): string => counted(count, EDITIONS_WORDS)
export const translationsCount = (count: number): string => counted(count, TRANSLATIONS_WORDS)

/** «2017 · 3 видання» under the title; no year, no year part. The canvas's genre has no data. */
export function workMetaLine(work: Pick<Work, 'firstPubYear'>, editionCount: number): string {
  return [
    work.firstPubYear === null ? null : String(work.firstPubYear),
    editionsCount(editionCount),
  ]
    .filter((part) => part !== null)
    .join(' · ')
}

export function isLongDescription(description: string): boolean {
  return description.length > DESCRIPTION_FOLD_LENGTH
}

/** The first `DESCRIPTION_FOLD_LENGTH` characters, cut at a word and closed with an ellipsis. */
export function foldedDescription(description: string): string {
  if (!isLongDescription(description)) return description

  const cut = description.slice(0, DESCRIPTION_FOLD_LENGTH)
  const space = cut.lastIndexOf(' ')

  return `${(space > 0 ? cut.slice(0, space) : cut).trimEnd()}…`
}

export interface FriendsLabel {
  text: string
  /** Some friend has it: the label takes the accent. */
  hasFriends: boolean
}

/** How many friends hold the original and each translation (`friendsByText` of `features/network`). */
export interface TextFriends {
  original: number
  translations: ReadonlyMap<string, number>
}

/** A known map without the key means nobody has it; no map means it is not known yet. */
function friendsOf(
  counts: ReadonlyMap<string, number> | undefined,
  key: string,
): FriendsLabel | undefined {
  return counts === undefined ? undefined : friendsLabel(counts.get(key) ?? 0)
}

function friendsLabel(count: number): FriendsLabel {
  return count > 0
    ? { text: `У друзів: ${String(count)}`, hasFriends: true }
    : { text: 'Немає в друзів', hasFriends: false }
}

export interface EditionRowView {
  id: string
  /** «Meridian Czernowitz, 2017». */
  title: string
  /** «українська · тверда · 320 с. · переклад: … · ISBN …». */
  line: string
  friends: FriendsLabel | undefined
}

/**
 * An edition's row in «Видання». Unknown language, format or pages are left out, as on every edition
 * line: an empty place is more honest than an invented value.
 */
export function editionRow(
  edition: Edition,
  friendsByEdition: ReadonlyMap<string, number> | undefined,
): EditionRowView {
  return {
    id: edition.id,
    title: editionTitle(edition),
    line: [
      edition.lang === null ? null : languageName(edition.lang),
      edition.format === null ? null : EDITION_FORMAT_LABELS[edition.format],
      edition.pageCount === null ? null : `${String(edition.pageCount)} с.`,
      edition.translator === null ? null : `переклад: ${edition.translator}`,
      edition.isbn13 === null ? null : `ISBN ${edition.isbn13}`,
    ]
      .filter((part) => part !== null)
      .join(' · '),
    friends: friendsOf(friendsByEdition, edition.id),
  }
}

export function editionTitle(edition: Pick<Edition, 'publisher' | 'year'>): string {
  const parts = [edition.publisher, edition.year === null ? null : String(edition.year)].filter(
    (part): part is string => part !== null && part !== '',
  )

  return parts.length === 0 ? 'Видання без вихідних даних' : parts.join(', ')
}

export interface TextRowView {
  /** A translation's id; `null` for the original. */
  translationId: string | null
  /** «Українська». */
  language: string
  isOriginal: boolean
  /** Original: «Інтернат · 2017 · 2 видання»; translation: «Перекладач · 2021 · повний · 1 видання». */
  line: string
  /** A translation's free-text notes, as the catalog has them. */
  notes: string | null
  friends: FriendsLabel | undefined
}

/**
 * «Оригінал і переклади» opens with the original: the work in its own language, with the editions of
 * the original text.
 */
export function originalRow(
  work: Pick<Work, 'title' | 'origLang' | 'firstPubYear'>,
  editions: readonly Edition[],
  friends: TextFriends | undefined,
): TextRowView {
  const originalEditions = editions.filter((edition) => edition.textKind === 'ORIGINAL').length

  return {
    translationId: null,
    language:
      work.origLang === null ? 'Мова оригіналу невідома' : capitalized(languageName(work.origLang)),
    isOriginal: true,
    line: [
      work.title,
      work.firstPubYear === null ? null : String(work.firstPubYear),
      editionsCount(originalEditions),
    ]
      .filter((part) => part !== null)
      .join(' · '),
    notes: null,
    friends: friends === undefined ? undefined : friendsLabel(friends.original),
  }
}

/** A translation with its §10.3 facts — full or abridged, notes — which are facts, not ratings. */
export function translationRow(
  translation: Translation,
  friends: TextFriends | undefined,
): TextRowView {
  return {
    translationId: translation.id,
    language: capitalized(languageName(translation.lang)),
    isOriginal: false,
    line: [
      translation.translator,
      translation.year === null ? null : String(translation.year),
      translation.isAbridged ? 'скорочений' : 'повний',
      translation.hasNotes ? 'з примітками' : null,
      translation.editionCount === 0 ? 'видань не додано' : editionsCount(translation.editionCount),
    ]
      .filter((part) => part !== null)
      .join(' · '),
    notes: translation.notes,
    friends: friendsOf(friends?.translations, translation.id),
  }
}

function capitalized(text: string): string {
  return text.charAt(0).toLocaleUpperCase('uk-UA') + text.slice(1)
}
