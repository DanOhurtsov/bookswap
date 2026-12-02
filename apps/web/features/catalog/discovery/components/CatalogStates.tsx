'use client'

import { BookOpenIcon } from 'lucide-react'
import Link from 'next/link'
import { CatalogScanner, SCAN_LABEL } from './CatalogSearchBar'

const SKELETON_ROWS = ['a', 'b', 'c', 'd', 'e', 'f'] as const

/** A search on its way (canvas «Скелетон рядка»): the rows it will fill, and the words for a reader. */
export function ResultsSkeleton() {
  return (
    <div className="catalog-skeleton" aria-busy="true">
      <p className="sr-only" role="status">
        Шукаю…
      </p>
      <ul className="catalog-rows" aria-hidden="true">
        {SKELETON_ROWS.map((key) => (
          <li key={key} className="catalog-row catalog-row--skeleton">
            <span className="catalog-sk catalog-sk--cover" />
            <span className="catalog-row__text">
              <span className="catalog-sk catalog-sk--title" />
              <span className="catalog-sk catalog-sk--meta" />
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Cards on their way: a whole first page of the overview, or the next one at the end of the grid. */
export function CardSkeletons({ count }: { count: number }) {
  return Array.from({ length: count }, (_, index) => (
    <li
      key={`skeleton-${String(index)}`}
      className="catalog-card catalog-card--skeleton"
      aria-hidden="true"
    >
      <span className="catalog-sk catalog-sk--card-cover" />
      <span className="catalog-sk catalog-sk--title" />
      <span className="catalog-sk catalog-sk--meta" />
    </li>
  ))
}

/** A search with no answer to show (canvas «Помилка пошуку»): what failed, and a retry. */
export function CatalogError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="catalog-panel catalog-panel--error">
      <h2 className="catalog-panel__title">Каталог тимчасово недоступний</h2>
      <p className="catalog-panel__text">{message}</p>
      <button type="button" className="catalog-button catalog-button--secondary" onClick={onRetry}>
        Спробувати ще раз
      </button>
    </div>
  )
}

type CatalogEmptyProps = {
  text: string
  /** Where «Додати в каталог» leads: `/catalog/new` with the text searched for. */
  newHref: string
  onScanned: (isbn: string) => void
}

/** Nothing found (canvas «Нічого не знайдено»): why, and the two ways on — add the book, or scan it. */
export function CatalogEmpty({ text, newHref, onScanned }: CatalogEmptyProps) {
  return (
    <div className="catalog-panel">
      <span className="catalog-panel__icon" aria-hidden="true">
        <BookOpenIcon />
      </span>
      <h2 className="catalog-panel__title">Нічого не знайдено</h2>
      <p className="catalog-panel__text">{text}</p>
      <div className="catalog-panel__actions">
        <Link className="catalog-button catalog-button--primary" href={newHref}>
          Додати в каталог
        </Link>
        <CatalogScanner
          label={SCAN_LABEL}
          className="catalog-button catalog-button--secondary"
          onValidIsbn={onScanned}
        />
      </div>
    </div>
  )
}
