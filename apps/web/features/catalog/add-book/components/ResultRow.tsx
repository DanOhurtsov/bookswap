import type { ReactNode } from 'react'
import { BookCover } from '@/components/BookCover'

type ResultSectionProps = {
  id: string
  title: string
  /** A line under the heading: what this half of the list is. */
  lede?: string
  /** `ResultRow` items. */
  children: ReactNode
}

/**
 * One half of the add search as the canvas «Add Book Page upd» draws it: a heading, an optional line under
 * it and the rows in one card. Our catalog and the external sources are separate sections — and separate
 * key spaces, since the halves are paged apart and may know the same edition.
 */
export function ResultSection({ id, title, lede, children }: ResultSectionProps) {
  return (
    <section className="add-search__section" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {lede !== undefined && <p className="add-search__section-lede">{lede}</p>}
      <ul className="add-search__rows">{children}</ul>
    </section>
  )
}

type ResultRowProps = {
  title: string
  coverUrl?: string | undefined
  authors?: string | undefined
  meta?: string | undefined
  /** The row's short add state («Додаю…», «✓ У моїй бібліотеці»), beside «Додати». */
  status?: ReactNode
  /**
   * The title is a button stretched over the whole row, and «Додати» is another; both open the result's
   * dialog (BS-114) and get `trigger` back for the focus. Neither adds anything by itself.
   */
  onSelect: (trigger: HTMLButtonElement) => void
}

/**
 * One result of the add search: the cover, the title, the authors and one line of facts, then the status
 * and «Додати» — beside the text from a tablet up, under it on a phone. Unknown values are simply absent.
 */
export function ResultRow({ title, coverUrl, authors, meta, status, onSelect }: ResultRowProps) {
  return (
    <li data-slot="result-card" className="add-result">
      {/* The inline cover, drawn at the canvas's row size by `.add-result` in globals.css. */}
      <BookCover url={coverUrl} alt={`Обкладинка «${title}»`} />

      {/* A title, an author or an ISBN with no spaces must break, not widen the row. */}
      <div className="add-result__text">
        <button
          type="button"
          // Opt out of the global `button:not([data-ui='button'])` rule in globals.css: this reads as a title.
          data-ui="button"
          aria-haspopup="dialog"
          className="add-result__title"
          onClick={(event) => {
            onSelect(event.currentTarget)
          }}
        >
          {title}
        </button>
        {authors !== undefined && authors !== '' && (
          <span className="add-result__authors">{authors}</span>
        )}
        {meta !== undefined && <span className="add-result__meta">{meta}</span>}
      </div>

      <div className="add-result__actions">
        {status}
        <button
          type="button"
          data-ui="button"
          aria-haspopup="dialog"
          aria-label={`Додати «${title}»`}
          // Above the title's stretched `::after`: «Додати» is its own target, never covered by the row's.
          className="manual-button manual-button--primary add-result__add"
          onClick={(event) => {
            onSelect(event.currentTarget)
          }}
        >
          Додати
        </button>
      </div>
    </li>
  )
}
