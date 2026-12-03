import type { AddSearchEditionItem } from '@bookswap/shared'
import type { QuickAddSlot } from '../model/quick-add-slots'
import { QuickAddStatus } from './QuickAddActions'
import { ResultRow } from './ResultRow'

type EditionResultCardProps = {
  item: AddSearchEditionItem
  /** Стан додавання цього видання в поточному сеансі; наявність на сервері — у `item.ownership`. */
  slot: QuickAddSlot | undefined
  /** Opens the dialog with this edition's details and actions (BS-114). */
  onSelect: (trigger: HTMLButtonElement) => void
}

/**
 * One row = one SPECIFIC edition (docs/plan/fast-book-add.md, §2.1–2.2): cover, title, authors, the
 * edition's year. Choosing the row opens the dialog with the details (publisher, language, format, ISBN)
 * and the actions (BS-114); the row keeps the short state — «Додаю…», «✓ У моїй бібліотеці». Unknown
 * fields are not filled with guesses: an empty one is simply absent.
 */
export function EditionResultCard({ item, slot, onSelect }: EditionResultCardProps) {
  const { edition, work, authors, ownership } = item

  return (
    <ResultRow
      title={work.title}
      coverUrl={edition.coverUrl ?? undefined}
      authors={authors.length === 0 ? undefined : authors.map((a) => a.name).join(', ')}
      meta={edition.year === null ? undefined : String(edition.year)}
      onSelect={onSelect}
      status={<QuickAddStatus slot={slot} ownership={ownership} />}
    />
  )
}
