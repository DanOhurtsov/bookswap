import type { AddSearchWorkItem } from '@bookswap/shared'
import { ResultRow } from './ResultRow'

type WorkResultCardProps = {
  item: AddSearchWorkItem
  onSelect: (trigger: HTMLButtonElement) => void
}

/**
 * A work with no edition in our catalog yet. It is an abstract result, not a specific book: its dialog
 * offers only «Уточнити дані» and says why — there is nothing to add, and a cover, an ISBN or a
 * translation is not invented. The row shows the first publication year, captioned as such.
 */
export function WorkResultCard({ item, onSelect }: WorkResultCardProps) {
  return (
    <ResultRow
      title={item.work.title}
      authors={
        item.authors.length === 0 ? undefined : item.authors.map((author) => author.name).join(', ')
      }
      meta={
        item.work.firstPubYear === null
          ? undefined
          : `Уперше видано ${String(item.work.firstPubYear)}`
      }
      onSelect={onSelect}
    />
  )
}
