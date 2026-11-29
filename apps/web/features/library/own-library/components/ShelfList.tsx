'use client'

import Link from 'next/link'
import { Fragment, useEffect, useRef, type ReactNode } from 'react'
import { BookOpenIcon, CircleAlertIcon, SearchXIcon } from 'lucide-react'
import type { LibraryView } from '@/app/lib/use-library'
import type { ResourceState } from '@/app/lib/use-resource'
import { cn } from '@/lib/utils'
import { EMPTY_SHELVES, type ShelfLayout } from '../model/shelf-view'
import type { ShelfList as ShelfListModel } from '../model/use-shelf-list'

/** As many placeholders as the widest grid has columns, twice: the first screen, not the shelf. */
const SKELETON = Array.from({ length: 12 }, (_, index) => `skeleton-${String(index)}`)

type ShelfListProps<TGroup extends { edition: { id: string } }> = {
  state: ResourceState<unknown>
  list: ShelfListModel<TGroup>
  view: LibraryView
  layout: ShelfLayout
  /** What «Нічого не знайдено» says about the filters that left nothing. */
  noResultsText: string
  /** Clears the search and the filters of a shelf that has them. */
  onReset?: () => void
  onRetry: () => void
  renderGroup: (group: TGroup) => ReactNode
}

/**
 * Every state of a shelf (canvas «Моя бібліотека — стани»): loading, a failed read with a retry the
 * person starts, an empty shelf, a search that found nothing, and the cards with «Показати ще». The
 * empty shelf and the empty search are never mixed up: the second keeps the filters on screen and
 * offers to clear them.
 */
export function ShelfList<TGroup extends { edition: { id: string } }>({
  state,
  list,
  view,
  layout,
  noResultsText,
  onReset,
  onRetry,
  renderGroup,
}: ShelfListProps<TGroup>) {
  if (state.status === 'loading') return <ShelfSkeleton layout={layout} />

  if (state.status === 'error') return <ShelfLoadError message={state.message} onRetry={onRetry} />

  if (list.view === undefined) return null

  if (list.view.empty === 'shelf') return <EmptyShelf view={view} />

  if (list.view.empty === 'results') {
    return (
      <div className="shelf-notice">
        <span className="shelf-notice__icon" aria-hidden="true">
          <SearchXIcon />
        </span>
        <h3 className="shelf-notice__title">Нічого не знайдено</h3>
        <p className="shelf-notice__text">{noResultsText}</p>
        {onReset !== undefined && (
          <button type="button" data-ui="button" className="library-button" onClick={onReset}>
            Скинути пошук і фільтри
          </button>
        )}
      </div>
    )
  }

  return (
    <ShelfCards
      layout={layout}
      groups={list.view.shown}
      nextPage={list.view.nextPage}
      onShowMore={list.showMore}
      renderGroup={renderGroup}
    />
  )
}

type ShelfCardsProps<TGroup extends { edition: { id: string } }> = {
  layout: ShelfLayout
  groups: readonly TGroup[]
  nextPage: number
  onShowMore: () => void
  renderGroup: (group: TGroup) => ReactNode
}

function ShelfCards<TGroup extends { edition: { id: string } }>({
  layout,
  groups,
  nextPage,
  onShowMore,
  renderGroup,
}: ShelfCardsProps<TGroup>) {
  const listRef = useRef<HTMLUListElement>(null)
  // The first card «Показати ще» opened: it takes the focus, which would otherwise be lost with the
  // button once the last page is open, and the reader goes on from where the new cards begin.
  const focusFrom = useRef<number | null>(null)

  useEffect(() => {
    const index = focusFrom.current

    if (index === null) return
    focusFrom.current = null
    listRef.current?.children.item(index)?.querySelector<HTMLElement>('.shelf-card__title')?.focus()
  }, [groups.length])

  return (
    <>
      <ul ref={listRef} className={cn('shelf', layout === 'list' ? 'shelf--list' : 'shelf--grid')}>
        {groups.map((group) => (
          <Fragment key={group.edition.id}>{renderGroup(group)}</Fragment>
        ))}
      </ul>

      {nextPage > 0 && (
        <div className="shelf-more">
          <button
            type="button"
            data-ui="button"
            className="library-button"
            onClick={() => {
              focusFrom.current = groups.length
              onShowMore()
            }}
          >
            Показати ще {nextPage}
          </button>
        </div>
      )}
    </>
  )
}

function ShelfSkeleton({ layout }: { layout: ShelfLayout }) {
  return (
    <>
      <p className="sr-only" role="status">
        Завантажую полицю…
      </p>
      <ul
        aria-hidden="true"
        className={cn('shelf shelf--skeleton', layout === 'list' ? 'shelf--list' : 'shelf--grid')}
      >
        {SKELETON.map((key) => (
          <li key={key} className="shelf-card">
            <span className="shelf-card__cover shelf-skeleton" />
            <span className="shelf-card__body">
              <span className="shelf-skeleton shelf-skeleton--title" />
              <span className="shelf-skeleton shelf-skeleton--line" />
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}

/** The canvas «Порожня полиця»: on «Мої книжки» it offers the two ways to fill the shelf. */
function EmptyShelf({ view }: { view: LibraryView }) {
  const { title, text } = EMPTY_SHELVES[view]

  return (
    <div className="shelf-notice">
      <span className="shelf-notice__icon shelf-notice__icon--accent" aria-hidden="true">
        <BookOpenIcon />
      </span>
      <h3 className="shelf-notice__title">{title}</h3>
      <p className="shelf-notice__text">{text}</p>
      {view === 'own' && (
        <div className="shelf-notice__actions">
          <Link href="/catalog/new" className="library-button library-button--primary">
            Додати книжку
          </Link>
          <Link href="/library/imports" className="library-button">
            Імпорт із CSV
          </Link>
        </div>
      )}
    </div>
  )
}

/** A read that failed. Nothing is read again on its own: the person retries. */
function ShelfLoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="shelf-notice shelf-notice--error" role="alert">
      <span className="shelf-notice__icon" aria-hidden="true">
        <CircleAlertIcon />
      </span>
      <h3 className="shelf-notice__title">Не вдалося завантажити бібліотеку</h3>
      <p className="shelf-notice__text">
        Перевірте з’єднання і спробуйте ще раз. Ваші книжки нікуди не зникли.
      </p>
      <p className="shelf-notice__text">{message}</p>
      <button type="button" data-ui="button" className="library-button" onClick={onRetry}>
        Спробувати ще раз
      </button>
    </div>
  )
}
