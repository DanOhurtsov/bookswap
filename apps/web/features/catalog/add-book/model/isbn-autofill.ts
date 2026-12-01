import type { BookLookupResult } from '@bookswap/shared'
import type { ManualFieldName, ManualFormValues } from './manual-form'

/** The fields a record can fill, in form order, each as the message after «Заповнити за ISBN» names it. */
const FILLABLE = [
  ['title', 'назва'],
  ['authors', 'автори'],
  ['lang', 'мова видання'],
  ['publisher', 'видавництво'],
  ['year', 'рік видання'],
  ['pageCount', 'кількість сторінок'],
  ['format', 'палітурка'],
  ['coverUrl', 'обкладинка'],
] as const satisfies readonly (readonly [ManualFieldName, string])[]

type FillableField = (typeof FILLABLE)[number][0]

export interface IsbnAutofill {
  /** Only the fields that change: each was empty in the draft and the source knows it. */
  patch: Partial<ManualFormValues>
  /** The same fields in form order — what the message names. */
  filled: FillableField[]
}

const isEmpty = (value: string): boolean => value.trim() === ''

/**
 * «Заповнити за ISBN»: what the exact ISBN record adds to the manual draft.
 *
 * Nothing the person typed is overwritten — a field takes the record's value only while it is empty. The
 * record describes ONE edition (`bookLookupResultSchema`): its year is the edition's `year`, never the
 * work's first publication year, and it says nothing about whether the text is a translation, so
 * «Це переклад?» stays as it is. With an existing work (`hasPresetWork`) the work's title and authors are
 * not the form's to fill.
 */
export function isbnAutofillOf(
  values: ManualFormValues,
  record: BookLookupResult,
  hasPresetWork: boolean,
): IsbnAutofill {
  const patch: Partial<ManualFormValues> = {}

  if (!hasPresetWork && isEmpty(values.title)) patch.title = record.title

  if (
    !hasPresetWork &&
    values.authors.every(isEmpty) &&
    record.authors !== undefined &&
    record.authors.length > 0
  ) {
    patch.authors = [...record.authors]
  }

  if (isEmpty(values.lang) && record.language !== undefined) patch.lang = record.language
  if (isEmpty(values.publisher) && record.publisher !== undefined && !isEmpty(record.publisher)) {
    patch.publisher = record.publisher.trim()
  }
  if (isEmpty(values.year) && record.publishedYear !== undefined) {
    patch.year = String(record.publishedYear)
  }
  if (isEmpty(values.pageCount) && record.pageCount !== undefined) {
    patch.pageCount = String(record.pageCount)
  }
  if (values.format === '' && record.format !== undefined) patch.format = record.format
  if (isEmpty(values.coverUrl) && record.coverUrl !== undefined && !isEmpty(record.coverUrl)) {
    patch.coverUrl = record.coverUrl.trim()
  }

  const filled = FILLABLE.flatMap(([name]) => (patch[name] === undefined ? [] : [name]))

  return { patch, filled }
}

/** The message after a record arrived: exactly what changed in the form, or that nothing did. */
export function isbnAutofillMessage(filled: readonly FillableField[]): string {
  if (filled.length === 0) {
    return 'Нових даних за цим ISBN немає: знайдене вже є у формі.'
  }

  const names = FILLABLE.flatMap(([name, label]) => (filled.includes(name) ? [label] : []))

  return `Заповнено за ISBN: ${names.join(', ')}. Перевірте дані.`
}
