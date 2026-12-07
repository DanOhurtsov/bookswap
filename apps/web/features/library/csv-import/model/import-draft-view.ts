import type {
  LibraryImportDraftResponse,
  LibraryImportRowResponse,
  LibraryImportRowStatus,
} from '@bookswap/shared'
import { countImportRows, type ImportRowFilter } from './import-draft-state'
import { IMPORT_ROW_STATUS_LABELS } from './import-labels'

/**
 * Canvas «Imports Page upd», the review screen: what it says about a draft, decided here and
 * rendered as is. Every number comes from the server's own document — `counts` for rows,
 * `readiness.copyCount` for copies — and rows and copies are never one number under two names:
 * a row with `quantity` 3 is one row and three copies.
 */

type Forms = readonly [one: string, few: string, many: string]

/** Ukrainian count agreement: 1 рядок, 2 рядки, 5 рядків, 11 рядків, 21 рядок. */
export function pluralForm(count: number, [one, few, many]: Forms): string {
  const last = count % 10
  const lastTwo = count % 100

  if (last === 1 && lastTwo !== 11) return one
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return few

  return many
}

const ROWS: Forms = ['рядок', 'рядки', 'рядків']
const COPIES: Forms = ['примірник', 'примірники', 'примірників']

function counted(count: number, forms: Forms): string {
  return `${String(count)} ${pluralForm(count, forms)}`
}

/** «128 рядків · завантажено 19.09.26»: the draft's own facts — the API keeps no file name. */
export function draftLede(draft: LibraryImportDraftResponse): string {
  const uploaded = new Date(draft.import.createdAt).toLocaleDateString('uk-UA', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  })

  return `${counted(draft.import.rowCount, ROWS)} · завантажено ${uploaded}`
}

/** «Показано 9 з 128 рядків», under the table: what the open filter leaves of the whole draft. */
export function shownRowsLabel(shown: number, total: number): string {
  return `Показано ${String(shown)} з ${String(total)} ${pluralForm(total, ['рядка', 'рядків', 'рядків'])}`
}

export type ImportStatTone = 'ready' | 'attention' | 'skipped'

export interface ImportStat {
  /** The filter the card opens: the same categories as the tabs, never new ones. */
  filter: Exclude<ImportRowFilter, 'all'>
  tone: ImportStatTone
  count: number
  label: string
}

const STAT_LABELS: Readonly<Record<ImportStatTone, Forms>> = {
  ready: ['готовий рядок', 'готові рядки', 'готових рядків'],
  attention: ['рядок потребує уваги', 'рядки потребують уваги', 'рядків потребують уваги'],
  skipped: ['пропущений рядок', 'пропущені рядки', 'пропущених рядків'],
}

/** The three cards over the rows — each a count of rows, from the server's tally. */
export function importStats(draft: LibraryImportDraftResponse): ImportStat[] {
  return (['ready', 'attention', 'skipped'] as const).map((tone) => {
    const count = countImportRows(draft, tone)

    return { filter: tone, tone, count, label: pluralForm(count, STAT_LABELS[tone]) }
  })
}

export interface CommitBarView {
  /** Copies, the unit the library counts in: «Буде додано: 3 примірники». */
  title: string
  /** Rows: why the button is off, or which rows the copies come from. */
  detail: string
  isReady: boolean
}

/**
 * The bar under the rows.
 *
 * `readiness.canCommit` and `readiness.copyCount` are rendered as received. Recomputing readiness
 * in the browser would be a second opinion on a question the server already answers, and the two
 * would drift the first time a rule changes (R7a: `copyCount` may legitimately exceed the 500 cap
 * after an edit, and the honest answer is the real number with `canCommit: false`).
 */
export function commitBarView(draft: LibraryImportDraftResponse): CommitBarView {
  const { readiness } = draft
  const title = `Буде додано: ${counted(readiness.copyCount, COPIES)}`

  if (!readiness.canCommit) return { title, detail: describeNotReady(draft), isReady: false }

  const ready = countImportRows(draft, 'ready')
  const skipped = countImportRows(draft, 'skipped')
  const fromRows = `з ${String(ready)} ${pluralForm(ready, ['готового рядка', 'готових рядків', 'готових рядків'])}`

  return {
    title,
    detail: skipped === 0 ? fromRows : `${fromRows} · пропущено: ${String(skipped)}`,
    isReady: true,
  }
}

/**
 * Why the button is off, in the server's own terms.
 *
 * 8g: `readiness.blockers` comes from the very function the commit endpoint re-runs under its
 * lock, so the sentence under the button and the refusal behind it cannot disagree. The first
 * blocker is shown rather than all of them: they are ordered, the first is the one to act on, and
 * a list of every way a draft is not ready reads as a wall rather than as a next step. The copy cap
 * has no blocker of its own (it keeps `IMPORT_TOO_LARGE`, R6a), so it is spelled out here.
 */
export function describeNotReady(draft: LibraryImportDraftResponse): string {
  const { readiness } = draft
  const [blocker] = readiness.blockers

  if (blocker === undefined) {
    return `Примірників у чернетці більше, ніж можна імпортувати за раз: ${String(readiness.copyCount)}.`
  }

  switch (blocker.reason) {
    case 'NOTHING_TO_IMPORT':
      return 'Імпортувати поки нічого: усі рядки пропущено.'
    case 'CONFLICTING_EDITION_ROWS':
      return `Кілька рядків описують той самий ISBN по-різному (${describeRows(blocker.rowNumbers)}). Зведіть їх до одного опису або пропустіть зайві.`
    default:
      return `Ще треба розібратися з рядками: ${String(countImportRows(draft, 'attention'))}.`
  }
}

function describeRows(rowNumbers: readonly number[]): string {
  const shown = rowNumbers.slice(0, 5).map(String).join(', ')

  return rowNumbers.length > 5 ? `рядки ${shown} й інші` : `рядки ${shown}`
}

/**
 * The done state's heading: «Додано 3 примірники». The commit sets `createdCopyCount`; the type
 * still allows null (it is null while the import is a draft), and then the heading claims no number.
 */
export function committedHeading(createdCopyCount: number | null): string {
  return createdCopyCount === null
    ? 'Імпорт завершено'
    : `Додано ${counted(createdCopyCount, COPIES)}`
}

/** The colour family of a row's result; the words are always beside it. */
export type ImportRowTone = 'ready' | 'new' | 'review' | 'invalid' | 'skipped'

const ROW_TONES: Readonly<Record<LibraryImportRowStatus, ImportRowTone>> = {
  READY_EXISTING_EDITION: 'ready',
  READY_CREATE_CHAIN: 'new',
  NEEDS_REVIEW: 'review',
  INVALID: 'invalid',
  SKIPPED: 'skipped',
}

export interface ImportRowView {
  title: string
  authors: string
  isbn: string
  /** Only when a row brings more than one copy — or a quantity the server could not read. */
  copies: string | undefined
  status: string
  tone: ImportRowTone
  /** The private note, as plain text. Shown to its owner only, never as HTML. */
  note: string | undefined
}

const SINGLE_COPY = new Set(['', '1'])

/**
 * One row as the table shows it. Parsed values win where the server has them; a row it could not
 * parse falls back to the cells exactly as they were in the file, so a broken row still says which
 * book it was about.
 */
export function importRowView(row: LibraryImportRowResponse): ImportRowView {
  const title = row.values?.title ?? row.cells.title
  const authors = row.values?.authors?.join(', ') ?? row.cells.authors.split('|').join(', ')
  const isbn = row.values?.isbn13 ?? row.cells.isbn13
  const quantity = row.values === null ? row.cells.quantity : String(row.values.quantity)

  return {
    title: title === '' ? 'Без назви' : title,
    authors: authors.trim() === '' ? '—' : authors,
    isbn: isbn === '' ? '—' : isbn,
    copies: SINGLE_COPY.has(quantity) ? undefined : describeCopies(quantity),
    status: IMPORT_ROW_STATUS_LABELS[row.status],
    tone: ROW_TONES[row.status],
    note: row.cells.note === '' ? undefined : row.cells.note,
  }
}

function describeCopies(quantity: string): string {
  const count = Number(quantity)

  return Number.isSafeInteger(count) && count > 0
    ? counted(count, COPIES)
    : `примірників: ${quantity}`
}
