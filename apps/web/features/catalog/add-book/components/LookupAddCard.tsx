import type { BookLookupResult } from '@bookswap/shared'
import type { QuickAddSlot } from '../model/quick-add-slots'
import { QuickAddStatus } from './QuickAddActions'
import { ResultRow } from './ResultRow'

type LookupAddCardProps = {
  lookup: BookLookupResult
  slot: QuickAddSlot | undefined
  onSelect: (trigger: HTMLButtonElement) => void
}

/** The edition an exact ISBN search found in an external source; its dialog adds it by that ISBN. */
export function LookupAddCard({ lookup, slot, onSelect }: LookupAddCardProps) {
  return (
    <ResultRow
      title={lookup.title}
      coverUrl={lookup.coverUrl}
      authors={lookup.authors?.join(', ')}
      meta={lookup.publishedYear === undefined ? undefined : String(lookup.publishedYear)}
      onSelect={onSelect}
      status={<QuickAddStatus slot={slot} />}
    />
  )
}
