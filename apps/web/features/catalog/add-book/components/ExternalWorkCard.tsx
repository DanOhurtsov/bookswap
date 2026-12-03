import type { ExternalSearchResult } from '@bookswap/shared'
import type { QuickAddSlot } from '../model/quick-add-slots'
import { QuickAddStatus } from './QuickAddActions'
import { ResultRow } from './ResultRow'

type ExternalWorkCardProps = {
  result: ExternalSearchResult
  /** `undefined` for a work record the server cannot be pointed at. */
  slot: QuickAddSlot | undefined
  onSelect: (trigger: HTMLButtonElement) => void
}

/**
 * A WORK record from an external source — not a specific edition. Its dialog says so and offers
 * «Додати до бібліотеки» (BS-114): the work, an "unspecified" edition and a copy whose publishing data is
 * unknown — and «Уточнити дані». The row shows the first publication year, captioned as such; an ISBN,
 * a publisher or a printing year is not invented from an aggregated record (docs/plan/fast-book-add.md, §2.4).
 */
export function ExternalWorkCard({ result, slot, onSelect }: ExternalWorkCardProps) {
  return (
    <ResultRow
      title={result.title}
      coverUrl={result.coverUrl}
      authors={result.authors?.join(', ')}
      meta={
        result.firstPublishedYear === undefined
          ? undefined
          : `Уперше видано ${String(result.firstPublishedYear)}`
      }
      onSelect={onSelect}
      status={<QuickAddStatus slot={slot} />}
    />
  )
}
