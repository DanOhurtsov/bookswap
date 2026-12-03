import type { Edition, Work } from '@bookswap/shared'
import { EDITION_FORMAT_LABELS } from '@/app/lib/labels'
import { languageName } from '@/app/lib/language-names'

/** One option of «Яке у вас видання?»: the publisher and year, then the rest of what is known. */
export interface EditionChoice {
  id: string
  title: string
  /** `undefined` — nothing more is known about this edition. */
  details: string | undefined
}

function joined(parts: readonly (string | undefined)[], separator: string): string | undefined {
  const known = parts.filter((part): part is string => part !== undefined && part !== '')

  return known.length === 0 ? undefined : known.join(separator)
}

/**
 * The line under the work's title on «Уточнити дані» (canvas «Add Book Page upd»): the first publication
 * and the original language — only what is known; the edition's year never stands in for the work's.
 */
export function workSummary(work: Pick<Work, 'firstPubYear' | 'origLang'>): string | undefined {
  return joined(
    [
      work.firstPubYear === null ? undefined : `Уперше видано ${String(work.firstPubYear)}`,
      work.origLang === null ? undefined : `мова оригіналу — ${languageName(work.origLang)}`,
    ],
    ' · ',
  )
}

/**
 * Every edition of the work as an option (canvas «Яке у вас видання?»). The title is the publisher and
 * the printing year; the details — language, cover, pages, translator, ISBN. Unknown values are left
 * out, never guessed; an edition with no publisher and no year says so instead of an empty title.
 */
export function editionChoice(edition: Edition): EditionChoice {
  return {
    id: edition.id,
    title:
      joined(
        [edition.publisher ?? undefined, edition.year === null ? undefined : String(edition.year)],
        ', ',
      ) ?? 'Видавництво й рік не вказані',
    details: joined(
      [
        edition.lang === null ? undefined : languageName(edition.lang),
        edition.format === null ? undefined : `${EDITION_FORMAT_LABELS[edition.format]} обкладинка`,
        edition.pageCount === null ? undefined : `${String(edition.pageCount)} с.`,
        edition.textKind === 'TRANSLATION' && edition.translator !== null
          ? `переклад: ${edition.translator}`
          : undefined,
        edition.isbn13 === null ? undefined : `ISBN ${edition.isbn13}`,
      ],
      ' · ',
    ),
  }
}
