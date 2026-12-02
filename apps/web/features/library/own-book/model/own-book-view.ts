import type { OwnBookResponse, OwnCopy, Visibility } from '@bookswap/shared'
import { CONDITION_LABELS, EDITION_FORMAT_LABELS } from '@/app/lib/labels'
import { languageName } from '@/app/lib/language-names'
import { canRecordHandover, canToggleOwnerStatus } from '@/features/library/own-library/index'
import { formatDay, localDay } from './day'

/** The canvas «Кому показувати»: the three values the API has, in the owner's words. */
export const VISIBILITY_CHOICES: readonly { value: Visibility; label: string }[] = [
  { value: 'PUBLIC', label: 'Усім' },
  { value: 'FRIENDS', label: 'Друзям' },
  { value: 'PRIVATE', label: 'Лише мені' },
]

const VISIBILITY_CHOICE_LABELS: Readonly<Record<Visibility, string>> = {
  PUBLIC: 'Усім',
  FRIENDS: 'Друзям',
  PRIVATE: 'Лише мені',
}

export interface CopyFact {
  label: string
  value: string
}

/** The «Можна попросити» switch: the owner's own two states, `AVAILABLE` and `UNAVAILABLE` (§5.1). */
export interface AvailabilityView {
  checked: boolean
  /** The loan state machine holds the status while the book is away or promised. */
  disabled: boolean
  hint: string
}

export interface OwnBookView {
  title: string
  /** The authors as one line, for the drawn cover. */
  authorNames: string
  /** «Фоліо, 2022 · українська · тверда обкладинка»; empty when the edition says nothing. */
  editionLine: string
  coverBookId: string
  coverUrl: string | null
  /** The general page of the work: the owner's page is one copy, this one is the book. */
  workHref: string
  workId: string
  note: string | null
  facts: CopyFact[]
  availability: AvailabilityView
  /** Archive and delete are for a copy at home with no loan holding it; the server says the same. */
  canRemove: boolean
  canRecordHandover: boolean
}

function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase('uk-UA') + text.slice(1)
}

/** «Фоліо, 2022»: the publisher and the year, whichever of them the edition has. */
function publishedOf({ edition }: OwnBookResponse): string {
  return [edition.publisher, edition.year === null ? null : String(edition.year)]
    .filter((part): part is string => part !== null && part !== '')
    .join(', ')
}

function editionLineOf(response: OwnBookResponse): string {
  const { edition } = response

  return [
    publishedOf(response),
    edition.lang === null ? '' : languageName(edition.lang),
    edition.format === null ? '' : `${EDITION_FORMAT_LABELS[edition.format]} обкладинка`,
  ]
    .filter((part) => part !== '')
    .join(' · ')
}

function factsOf(response: OwnBookResponse): CopyFact[] {
  const { copy, edition } = response
  const published = publishedOf(response)
  const facts: (CopyFact | null)[] = [
    { label: 'Стан', value: CONDITION_LABELS[copy.condition] },
    { label: 'Кому показувати', value: VISIBILITY_CHOICE_LABELS[copy.visibility] },
    published === '' ? null : { label: 'Видання', value: published },
    edition.format === null
      ? null
      : { label: 'Обкладинка', value: capitalize(EDITION_FORMAT_LABELS[edition.format]) },
    edition.lang === null ? null : { label: 'Мова', value: capitalize(languageName(edition.lang)) },
    edition.isbn13 === null ? null : { label: 'ISBN', value: edition.isbn13 },
    copy.acquiredAt === null
      ? null
      : { label: 'Коли зʼявилася', value: formatDay(copy.acquiredAt) },
    { label: 'Додано', value: formatDay(localDay(copy.createdAt)) },
  ]

  return facts.filter((fact): fact is CopyFact => fact !== null)
}

function availabilityOf(copy: OwnCopy): AvailabilityView {
  const disabled = !canToggleOwnerStatus(copy)

  return {
    checked: copy.status === 'AVAILABLE',
    disabled,
    hint: disabled
      ? copy.isHome
        ? 'Поки є домовленість про передачу, змінити не можна.'
        : 'Поки книжка не вдома, змінити не можна.'
      : copy.visibility === 'PRIVATE'
        ? 'Зараз книжку бачите лише ви, тож попросити її ніхто не може. Кому показувати — у «Редагувати».'
        : 'Вимкніть, якщо тимчасово не даєте книжку. Друзі й далі бачать її на полиці.',
  }
}

/** Everything the page shows that is not a straight read of the response, decided once. */
export function toOwnBookView(response: OwnBookResponse): OwnBookView {
  const { copy, work, authors, edition } = response

  return {
    title: work.title,
    authorNames: authors.map((author) => author.name).join(', '),
    editionLine: editionLineOf(response),
    coverBookId: edition.id,
    coverUrl: edition.coverUrl,
    workHref: `/works/${encodeURIComponent(work.id)}`,
    workId: work.id,
    note: copy.note,
    facts: factsOf(response),
    availability: availabilityOf(copy),
    canRemove: copy.isHome && copy.activeLoan === null,
    canRecordHandover: canRecordHandover(copy),
  }
}
