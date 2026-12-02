'use client'

import Link from 'next/link'
import { FormStatus } from '@/components/Form/FormStatus'
import {
  discoveryNextPage,
  useCatalogDiscovery,
  type CatalogDiscoverySearch,
} from '@/app/lib/use-catalog'
import { SearchPagination } from '@/features/catalog/add-book/index.client'
import type { RequestOutcome } from '@/features/network/index.client'
import { emptyText, foundLabel } from '../model/catalog-view'
import type { CatalogAddress } from '../model/use-catalog-address'
import { useFocusKeptInResults } from '../model/use-focus-kept-in-results'
import { CatalogResultRow } from './CatalogResultRow'
import { CatalogEmpty, CatalogError, ResultsSkeleton } from './CatalogStates'

type CatalogResultsProps = {
  search: CatalogDiscoverySearch
  address: CatalogAddress
  newHref: string
  onScanned: (isbn: string) => void
}

/**
 * The results of a query (canvas «Результати»): the count said aloud, a row per work, the page links,
 * and the way to add a book that is not here. A request made from a row reads the list again so
 * `canRequest` can flip; the list on screen stays while it is read (`refresh`).
 */
export function CatalogResults({ search, address, newHref, onScanned }: CatalogResultsProps) {
  const discovery = useCatalogDiscovery(search, address.page)
  const state = discovery.state
  const keptFocus = useFocusKeptInResults()

  // The list keeps only copies at home (`availability=AVAILABLE` by default): read at once after
  // LOAN_COPY_UNAVAILABLE, it would take the copy's row — and the explanation in it — away. That list
  // is read once the explanation is closed; every other outcome reads it at once (issue #87).
  const readAfterRequest = (outcome: RequestOutcome) =>
    outcome === 'unavailable' ? undefined : discovery.refresh()
  const readAfterClosing = (outcome: RequestOutcome) => {
    if (outcome === 'unavailable') void discovery.refresh()
  }

  // A failed background read still shows the answer it was to replace (and the outcomes in its rows).
  const response =
    state.status === 'ready' || state.status === 'refreshFailed' ? state.response : undefined

  return (
    <>
      {state.status === 'idle' && <p className="catalog-note">Уведіть щонайменше два символи.</p>}
      {state.status === 'loading' && <ResultsSkeleton />}
      {state.status === 'error' && (
        <CatalogError message={state.message} onRetry={() => void discovery.searchAgain()} />
      )}

      {/* Mounted for as long as the search has an answer, through every read of it in the background:
          the place the focus goes when a read takes away the element that held it. */}
      {response !== undefined && (
        <section
          aria-label="Результати пошуку"
          tabIndex={-1}
          className="catalog-results"
          {...keptFocus}
        >
          {state.status === 'refreshFailed' && (
            <div className="catalog-refresh">
              <FormStatus
                error={
                  new Error(
                    `Не вдалося оновити список, показано попередні результати. ${state.message}`,
                  )
                }
              />
              <button
                type="button"
                className="catalog-button catalog-button--secondary"
                onClick={() => void discovery.refresh()}
              >
                Повторити
              </button>
            </div>
          )}

          <p className="catalog-count" aria-live="polite">
            {response.results.length > 0 ? foundLabel(response.total) : ''}
          </p>

          {response.results.length > 0 ? (
            <ul className="catalog-rows">
              {response.results.map((result) => (
                <CatalogResultRow
                  key={result.work.id}
                  result={result}
                  onRequested={readAfterRequest}
                  onOutcomeClosed={readAfterClosing}
                />
              ))}
            </ul>
          ) : (
            <CatalogEmpty
              text={emptyText({
                query: search.query.trim(),
                page: address.page,
                scope: search.scope,
              })}
              newHref={newHref}
              onScanned={onScanned}
            />
          )}
        </section>
      )}

      {state.status !== 'idle' && (
        <SearchPagination
          page={address.page}
          pageSize={address.pageSize}
          next={discoveryNextPage(address.page, response)}
          currentHasRows={(response?.results.length ?? 0) > 0}
          hrefFor={(target) => address.hrefFor(target)}
          onPageSizeChange={(size) => {
            address.push({ pageSize: size })
          }}
        />
      )}

      {response !== undefined && response.results.length > 0 && <AddHint newHref={newHref} />}
    </>
  )
}

/** Under the results (canvas «Підказка під результатами»): a book or an edition that is not here. */
export function AddHint({ newHref }: { newHref: string }) {
  return (
    <div className="catalog-hint">
      <span>Немає потрібної книжки чи видання?</span>
      <Link className="catalog-button catalog-button--secondary" href={newHref}>
        Додати в каталог
      </Link>
    </div>
  )
}
