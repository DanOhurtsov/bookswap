'use client'

import { LoaderCircleIcon } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useRef } from 'react'
import type { CatalogDiscoveryResult } from '@bookswap/shared'
import type { CatalogDiscoverySearch } from '@/app/lib/use-catalog'
import { ShelfCover } from '@/components/ShelfCover'
import { catalogBookView, emptyText, moreLabel, shownLabel } from '../model/catalog-view'
import type { CatalogAddress } from '../model/use-catalog-address'
import { useCatalogOverview, type OverviewTail } from '../model/use-catalog-overview'
import { CardSkeletons, CatalogEmpty, CatalogError } from './CatalogStates'

type CatalogOverviewProps = {
  search: CatalogDiscoverySearch
  address: CatalogAddress
  newHref: string
  onScanned: (isbn: string) => void
}

/**
 * The circle without a query: «Доступні від друзів», the works with a copy at home among the viewer's
 * own and friends' books, by title — the cards of the canvas, without a request (the work's page has
 * one). The opened pages are `page` of the address, so a link and Back show as many as were opened.
 */
export function CatalogOverview({ search, address, newHref, onScanned }: CatalogOverviewProps) {
  const overview = useCatalogOverview(search, address.page)
  const state = overview.state

  return (
    <section className="catalog-overview" aria-labelledby="catalog-overview-title">
      <h2 id="catalog-overview-title" className="catalog-section-title">
        Доступні від друзів
      </h2>

      {state.status === 'loading' && (
        <div aria-busy="true">
          <p className="sr-only" role="status">
            Шукаю…
          </p>
          <ul className="catalog-cards">
            <CardSkeletons count={address.pageSize} />
          </ul>
        </div>
      )}

      {state.status === 'error' && (
        <CatalogError message={state.message} onRetry={() => void overview.searchAgain()} />
      )}

      {state.status === 'ready' &&
        (state.results.length === 0 ? (
          <CatalogEmpty
            text={emptyText({ query: '', page: 1, scope: search.scope })}
            newHref={newHref}
            onScanned={onScanned}
          />
        ) : (
          <OverviewCards
            results={state.results}
            total={state.total}
            tail={state.tail}
            pageSize={address.pageSize}
            onMore={() => {
              address.replace({ page: address.page + 1 })
            }}
            onRetry={(page) => void overview.retryPage(page)}
          />
        ))}
    </section>
  )
}

type OverviewCardsProps = {
  results: readonly CatalogDiscoveryResult[]
  total: number
  tail: OverviewTail
  pageSize: number
  onMore: () => void
  onRetry: (page: number) => void
}

/**
 * The cards and «Показати ще» (canvas C40): the count said aloud; the next page's skeletons at the end
 * of the grid while it loads; the first new card takes the focus, so the reader goes on from there and
 * the focus is not lost with the button once everything is shown.
 */
function OverviewCards({ results, total, tail, pageSize, onMore, onRetry }: OverviewCardsProps) {
  const list = useRef<HTMLUListElement>(null)
  const focusFrom = useRef<number | null>(null)

  useEffect(() => {
    const index = focusFrom.current

    if (index === null || index >= results.length) return
    focusFrom.current = null
    list.current?.querySelectorAll<HTMLElement>('.catalog-card__link').item(index)?.focus()
  }, [results.length])

  return (
    <>
      <ul ref={list} className="catalog-cards">
        {results.map((result) => (
          <OverviewCard key={result.work.id} result={result} />
        ))}
        {tail.kind === 'loading' && (
          <CardSkeletons count={Math.min(pageSize, total - results.length)} />
        )}
      </ul>

      <div className="catalog-more">
        <span className="catalog-more__count" aria-live="polite">
          {shownLabel(results.length, total)}
        </span>
        {(tail.kind === 'more' || tail.kind === 'loading') && (
          // One button through the load: `aria-disabled` keeps the focus on it until the new cards take it.
          <button
            type="button"
            className="catalog-button catalog-button--secondary"
            aria-disabled={tail.kind === 'loading' ? true : undefined}
            aria-busy={tail.kind === 'loading' ? true : undefined}
            onClick={() => {
              if (tail.kind === 'loading') return
              focusFrom.current = results.length
              onMore()
            }}
          >
            {tail.kind === 'loading' ? (
              <>
                <LoaderCircleIcon aria-hidden="true" className="catalog-spin" />
                Завантажуємо…
              </>
            ) : (
              moreLabel(results.length, total, pageSize)
            )}
          </button>
        )}
        {tail.kind === 'failed' && (
          <>
            <span role="alert" className="catalog-more__error">
              Не вдалося довантажити. Спробуйте ще раз.
            </span>
            <button
              type="button"
              className="catalog-button catalog-button--secondary"
              onClick={() => {
                focusFrom.current = results.length
                onRetry(tail.page)
              }}
            >
              Спробувати ще раз
            </button>
          </>
        )}
      </div>
    </>
  )
}

/** One work of the overview (canvas «Картка твору (без запиту)»): one link, the cover lifts. */
function OverviewCard({ result }: { result: CatalogDiscoveryResult }) {
  const book = catalogBookView(result)
  const titleId = `catalog-card-${book.workId}`

  return (
    <li className="catalog-card">
      <Link
        className="catalog-card__link"
        href={book.href}
        aria-labelledby={titleId}
        aria-describedby={`${titleId}-details`}
      >
        <ShelfCover
          bookId={book.workId}
          url={book.coverUrl}
          title={book.title}
          authors={book.authors}
        />
        <span id={titleId} className="catalog-card__title">
          {book.title}
        </span>
        <span id={`${titleId}-details`} className="catalog-card__details">
          {book.authors !== '' && <span className="catalog-card__authors">{book.authors}</span>}
          <span className="catalog-card__friends" data-has-friends={book.friendCount > 0}>
            {book.friendsLabel}
          </span>
        </span>
      </Link>
    </li>
  )
}
