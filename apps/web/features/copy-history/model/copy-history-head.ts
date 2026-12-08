import type { HistoryCopy } from '@bookswap/shared'
import { EDITION_FORMAT_LABELS } from '@/app/lib/labels'
import type { CopyOwnership } from '@/features/library/own-book/index.client'

export interface TrailLink {
  href: string
  label: string
}

/** «‹ back / crumb / Історія»: the crumb only where it says more than the way back. */
export interface CopyHistoryTrail {
  back: TrailLink
  crumb: TrailLink | null
}

export interface CopyHistoryHead {
  title: string
  /** The authors in a line, `''` when the work has none. */
  authors: string
  /** «Фоліо, 2022 · тверда», `''` when the edition says nothing of itself. */
  edition: string
  /** The work: open to everyone who may read this history, whoever owns the copy. */
  workHref: string
  /** The owner's page of this copy (`/library/:entryId`): only when the copy is known to be theirs. */
  entryHref: string | null
  /** `null` while ownership is being asked: no way back is drawn that may turn out wrong. */
  trail: CopyHistoryTrail | null
  /** The cover's colours follow the edition, as on the copy's own page. */
  coverBookId: string
  coverUrl: string | null
}

/**
 * Canvas «Історія примірника», the head: the book and where to go from here. Who owns the copy is
 * not in the history (`historyCopySchema` carries no owner on purpose); it comes from `ownership`
 * alone — never from the names or the loans, which a friend's view has as well.
 */
export function toCopyHistoryHead(copy: HistoryCopy, ownership: CopyOwnership): CopyHistoryHead {
  const workHref = `/works/${encodeURIComponent(copy.work.id)}`
  const entryHref = ownership === 'own' ? `/library/${encodeURIComponent(copy.id)}` : null

  return {
    title: copy.work.title,
    authors: copy.authors.map((author) => author.name).join(', '),
    edition: editionLine(copy.edition),
    workHref,
    entryHref,
    trail: trailOf(ownership, { href: workHref, label: copy.work.title }, entryHref),
    coverBookId: copy.edition.id,
    coverUrl: copy.edition.coverUrl,
  }
}

/**
 * The owner came from the shelf: «‹ Моя бібліотека / Назва / Історія», the title being the copy's page.
 * Anyone else has no shelf here, so the way back is the work.
 */
function trailOf(
  ownership: CopyOwnership,
  work: TrailLink,
  entryHref: string | null,
): CopyHistoryTrail | null {
  if (ownership === 'checking') return null

  if (entryHref === null) return { back: work, crumb: null }

  return {
    back: { href: '/library', label: 'Моя бібліотека' },
    crumb: { href: entryHref, label: work.label },
  }
}

/** The canvas's «Фоліо, 2022 · тверда»: the publisher with the year, then the binding. */
function editionLine(edition: HistoryCopy['edition']): string {
  const imprint = [edition.publisher, edition.year === null ? null : String(edition.year)]
    .filter((part): part is string => part !== null && part !== '')
    .join(', ')
  const format = edition.format === null ? '' : EDITION_FORMAT_LABELS[edition.format]

  return [imprint, format].filter((part) => part !== '').join(' · ')
}
