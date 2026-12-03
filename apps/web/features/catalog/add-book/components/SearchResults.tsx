'use client'

import type {
  AddSearchExternalItem,
  AddSearchItem,
  AddSearchResponse,
  BookLookupResult,
  CopyEntryMethod,
} from '@bookswap/shared'
import { useRouter } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { describeAddBookError } from '@/app/lib/catalog-errors'
import { searchHref, type SearchAddress } from '@/app/lib/search-page'
import type { KeyedState } from '@/app/lib/use-keyed-request'
import { addResultView, type AddResultSubject } from '../model/add-result-view'
import type { ExternalSearchState } from '../model/external-search-state'
import type { QuickAddSlot } from '../model/quick-add-slots'
import { ADD_BOOK_PATH } from '../model/search-address-urls'
import type { EmptyStateKind, SearchResultsView } from '../model/search-results-view'
import type { QuickAddApi } from '../model/use-quick-add'
import { AddResultDialog } from './AddResultDialog'
import { EditionResultCard } from './EditionResultCard'
import { ExternalEditionCard } from './ExternalEditionCard'
import { ExternalSearchStatus } from './ExternalSearchStatus'
import { ExternalWorkCard } from './ExternalWorkCard'
import { LookupAddCard } from './LookupAddCard'
import { ResultSection } from './ResultRow'
import { SearchPagination } from './SearchPagination'
import { WorkResultCard } from './WorkResultCard'

/** The heading of each empty state: only a search that really looked everywhere says «нічого не знайдено». */
const EMPTY_STATE_TITLE: Record<EmptyStateKind, (query: string) => string> = {
  BLIND: () => 'Відкриті джерела не відповіли',
  AUTO_IDLE: (query) => `У каталозі BookSwap немає «${query}»`,
  PLAIN: (query) => `Нічого не знайдено за «${query}»`,
}

const EMPTY_STATE_TEXT: Record<EmptyStateKind, string> = {
  BLIND:
    'У BookSwap нічого схожого немає, а зовнішні каталоги не відповіли — чи є там ця книжка, невідомо.',
  AUTO_IDLE:
    'У нашому каталозі нічого схожого немає. Додайте символ або натисніть «Шукати» — тоді пошук піде й у зовнішні каталоги.',
  PLAIN: 'Нічого схожого не знайшлося.',
}

type SearchResultsProps = {
  view: SearchResultsView<BookLookupResult>
  request: KeyedState<AddSearchResponse>
  lookup: KeyedState<BookLookupResult>
  external: ExternalSearchState<AddSearchExternalItem>
  /** Normalized ISBN when the executed query is one. */
  isbn: string | undefined
  address: SearchAddress
  parameters: URLSearchParams
  quick: QuickAddApi
  entryMethod: CopyEntryMethod
  /** «Спробувати ще раз» after a failed search: the same full search as «Шукати». */
  onRetry: () => void
}

/**
 * Everything under the search bar, as the canvas «Add Book Page upd» draws it: «У каталозі BookSwap» and
 * «Знайдено у відкритих джерелах» as two sections of rows, the loading, error and empty states, and the
 * page controls below them.
 */
export function SearchResults({
  view,
  request,
  lookup,
  external,
  isbn,
  address,
  parameters,
  quick,
  entryMethod,
  onRetry,
}: SearchResultsProps) {
  const router = useRouter()
  const { response, items, externalItems, redundantLookup, lookupCard } = view
  // The chosen result is a snapshot: the list may move on underneath, the dialog keeps its subject.
  // It stays after closing so the content does not vanish while the dialog animates out.
  // `trigger` — the card button that opened it: focus goes back there.
  const [chosen, setChosen] = useState<{
    subject: AddResultSubject
    trigger: HTMLButtonElement
    open: boolean
  }>()

  function choose(subject: AddResultSubject): (trigger: HTMLButtonElement) => void {
    return (trigger) => {
      setChosen({ subject, trigger, open: true })
    }
  }

  /** The card's add state: the same slot its dialog acts on. */
  function slotOf(subject: AddResultSubject): QuickAddSlot | undefined {
    const { quickAdd } = addResultView(subject)

    return quickAdd === undefined ? undefined : quick.slotFor(quickAdd.identities)
  }

  function card(item: AddSearchItem | AddSearchExternalItem): ReactNode {
    if (item.kind === 'WORK') {
      return <WorkResultCard key={item.key} item={item} onSelect={choose({ kind: 'WORK', item })} />
    }

    if (item.kind === 'EDITION') {
      const subject: AddResultSubject = { kind: 'EDITION', item }

      return (
        <EditionResultCard
          key={item.key}
          item={item}
          slot={slotOf(subject)}
          onSelect={choose(subject)}
        />
      )
    }

    const subject: AddResultSubject = { kind: 'EXTERNAL', result: item.result }

    return item.result.kind === 'WORK' ? (
      <ExternalWorkCard
        key={item.key}
        result={item.result}
        slot={slotOf(subject)}
        onSelect={choose(subject)}
      />
    ) : (
      <ExternalEditionCard
        key={item.key}
        result={item.result}
        slot={slotOf(subject)}
        onSelect={choose(subject)}
      />
    )
  }

  const foundExternal = lookupCard !== undefined || externalItems.length > 0
  const showSkeleton = view.localLoading && items.length === 0 && !foundExternal

  return (
    <>
      {request.status === 'error' && (
        <div className="add-search__panel add-search__panel--error" role="alert">
          <div>
            <p className="add-search__panel-title">Пошук тимчасово недоступний</p>
            <p>{describeAddBookError(request.error)}</p>
          </div>
          <button
            type="button"
            data-ui="button"
            className="manual-button manual-button--secondary"
            onClick={onRetry}
          >
            Спробувати ще раз
          </button>
        </div>
      )}

      {showSkeleton && (
        <div className="add-search__rows" aria-busy="true" aria-label="Шукаємо книжки">
          {[0, 1, 2].map((placeholder) => (
            <div key={placeholder} className="add-result add-result--placeholder">
              <span className="add-skeleton add-skeleton--cover" />
              <span className="add-result__text">
                <span className="add-skeleton add-skeleton--title" />
                <span className="add-skeleton add-skeleton--line" />
              </span>
            </div>
          ))}
        </div>
      )}

      {items.length > 0 && (
        <ResultSection id="add-search-catalog" title="У каталозі BookSwap">
          {items.map(card)}
        </ResultSection>
      )}

      {/* Two lists, two key spaces: the halves are paged apart and may know the same edition. */}
      {foundExternal && (
        <ResultSection
          id="add-search-external"
          title="Знайдено у відкритих джерелах"
          lede="Open Library і Google Books. Книжку, якої ще немає в каталозі, ми додамо для всіх."
        >
          {lookupCard !== undefined && isbn !== undefined && (
            <LookupAddCard
              lookup={lookupCard}
              slot={slotOf({ kind: 'LOOKUP', isbn, lookup: lookupCard })}
              onSelect={choose({ kind: 'LOOKUP', isbn, lookup: lookupCard })}
            />
          )}
          {externalItems.map(card)}
        </ResultSection>
      )}

      <ExternalSearchStatus state={external} localLoading={view.localLoading} />

      {lookup.status === 'error' && !redundantLookup && response !== undefined && (
        <p className="add-search__note">{describeAddBookError(lookup.error)}</p>
      )}

      {view.emptyState !== undefined && (
        <section
          className="add-search__panel add-search__panel--empty"
          aria-labelledby="add-search-empty"
        >
          <h2 id="add-search-empty">{EMPTY_STATE_TITLE[view.emptyState](address.q)}</h2>
          <p>{EMPTY_STATE_TEXT[view.emptyState]}</p>
        </section>
      )}

      {view.pageEmpty && (
        <p className="add-search__panel add-search__panel--empty">
          На цій сторінці результатів немає.
        </p>
      )}

      <AddResultDialog
        view={chosen === undefined ? undefined : addResultView(chosen.subject)}
        open={chosen?.open === true}
        quick={quick}
        entryMethod={entryMethod}
        parameters={parameters}
        trigger={chosen?.trigger}
        onClose={() => {
          setChosen((current) => current && { ...current, open: false })
        }}
      />

      {view.showPagination && (
        <SearchPagination
          page={address.page}
          pageSize={address.pageSize}
          next={view.next}
          currentHasRows={view.currentHasRows}
          hrefFor={(target) => searchHref(ADD_BOOK_PATH, parameters, { q: address.q, ...target })}
          onPageSizeChange={(pageSize) => {
            router.push(searchHref(ADD_BOOK_PATH, parameters, { q: address.q, page: 1, pageSize }))
          }}
        />
      )}
    </>
  )
}
