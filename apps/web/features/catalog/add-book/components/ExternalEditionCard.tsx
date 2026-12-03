import type { ExternalSearchResult } from '@bookswap/shared'
import type { QuickAddSlot } from '../model/quick-add-slots'
import { QuickAddStatus } from './QuickAddActions'
import { ResultRow } from './ResultRow'

type ExternalEditionCardProps = {
  result: ExternalSearchResult
  /** `undefined` too for an edition the server cannot be pointed at (no ISBN, no addressable record). */
  slot: QuickAddSlot | undefined
  onSelect: (trigger: HTMLButtonElement) => void
}

/**
 * A specific edition from an external source — the same row as our own edition's; choosing it opens the
 * dialog with the details, the source attribution and the actions (BS-114).
 *
 * Shows only what the source actually reported: an empty field is simply absent — no dashes and no
 * «невідомо» (§6.3, item 7). The year is the printing year; the work-level first publication year an
 * edition may also carry stays in the dialog.
 */
export function ExternalEditionCard({ result, slot, onSelect }: ExternalEditionCardProps) {
  return (
    <ResultRow
      title={result.title}
      coverUrl={result.coverUrl}
      authors={result.authors?.join(', ')}
      meta={result.publishedYear === undefined ? undefined : String(result.publishedYear)}
      onSelect={onSelect}
      status={<QuickAddStatus slot={slot} />}
    />
  )
}
