'use client'

import type { LibraryGroup, LibraryQueryRequest } from '@bookswap/shared'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FormStatus } from '@/components/Form/FormStatus'
import { useOwnLibrary } from '@/app/lib/use-library'
import { ShelfReadingStatus } from '@/features/reading-status/index.client'
import { LIBRARY_PATH, filtersKey, libraryBookHref } from '../model/library-address'
import {
  ARCHIVED_PLACE,
  effectiveSort,
  groupPlace,
  isFiltered,
  noResultsText,
  ownCopyPlace,
} from '../model/shelf-view'
import { useLibraryFilters } from '../model/use-library-filters'
import { useShelfActions, type ShelfActions } from '../model/use-shelf-actions'
import { useShelfList } from '../model/use-shelf-list'
import { ArchivedCopyRow, CopyRow, type CopyPlacement } from './CopyRow'
import { LibraryFilterForm } from './LibraryFilterForm'
import { ShelfFrame, type ShelfFrameControls } from './ShelfFrame'
import { ShelfList } from './ShelfList'
import { ShelfCard } from './ShelfParts'

/**
 * Where a card leads: the page of the group's first copy (the order the API gives). A group always
 * has a copy; the fallback only satisfies the type.
 */
function groupHref(group: LibraryGroup): string {
  const [first] = group.copies

  return first === undefined ? LIBRARY_PATH : libraryBookHref(first.id)
}

/**
 * A card with one copy is that copy's way in, and its menu goes to the corner. A card with several
 * leads to the first, so each copy gets a row with its own link, by its own id.
 */
function placementOf(group: LibraryGroup, index: number, copyId: string): CopyPlacement {
  return group.copies.length > 1
    ? { kind: 'row', number: index + 1, href: libraryBookHref(copyId) }
    : { kind: 'corner' }
}

type OwnShelfProps = {
  view: 'own' | 'out' | 'archive'
  /** The filters of the address; empty outside the own view. */
  filters: LibraryQueryRequest
  controls: ShelfFrameControls
  onApplyFilters: (filters: LibraryQueryRequest) => void
}

/**
 * The owner's own copies: all of them, the ones that are out, or the archive. The shelf actions live
 * here, so they survive switching between these three views; the filters do not, they belong to the
 * own view and come from the address.
 */
export function OwnShelf({ view, filters, controls, onApplyFilters }: OwnShelfProps) {
  const filterForm = useLibraryFilters({ applied: filters, onApply: onApplyFilters })
  const { state, reload } = useOwnLibrary(view, filterForm.applied)
  const actions = useShelfActions(reload)
  const sort = effectiveSort(view, controls.sort)
  const filtered = isFiltered(filters)
  const list = useShelfList(state, {
    listKey: `${view}?${filtersKey(filters)}&${sort}`,
    sort,
    filtered,
  })

  return (
    <ShelfFrame
      controls={controls}
      tabCount={list.view?.tabCount}
      resultLabel={list.view?.resultLabel}
      isLoading={state.status === 'loading'}
      filters={view === 'own' ? <LibraryFilterForm filters={filterForm} /> : undefined}
    >
      <FormStatus error={actions.failure} />

      <ShelfList
        state={state}
        list={list}
        view={view}
        layout={controls.layout}
        noResultsText={noResultsText(filters)}
        onReset={filterForm.resetFilters}
        onRetry={() => {
          void reload()
        }}
        renderGroup={(group) => (
          <OwnGroupCard group={group} view={view} actions={actions} onSaved={reload} />
        )}
      />

      <ConfirmDialog
        open={actions.pendingDelete !== undefined}
        title="Видалити примірник?"
        description="Запис зникне з вашої бібліотеки разом із нотаткою. Видалити можна лише примірник, який ніколи не мав позичань (навіть відхилених чи скасованих): історія позичань не стирається. Якщо книжки вже немає у вас — скористайтеся «Архівувати»."
        confirmLabel="Видалити"
        pending={actions.isBusy}
        onConfirm={actions.confirmDelete}
        onCancel={actions.cancelDelete}
      />
    </ShelfFrame>
  )
}

type OwnGroupCardProps = {
  group: LibraryGroup
  view: OwnShelfProps['view']
  actions: ShelfActions
  onSaved: () => Promise<void>
}

/** One edition of my own: the card, its copies' menus and, for the whole work, my reading status. */
function OwnGroupCard({ group, view, actions, onSaved }: OwnGroupCardProps) {
  const archived = view === 'archive'
  const places = group.copies.map((copy) => (archived ? ARCHIVED_PLACE : ownCopyPlace(copy)))
  const book = {
    coverId: group.edition.id,
    coverUrl: group.edition.coverUrl,
    title: group.work.title,
    authors: group.authors.map((author) => author.name).join(', '),
  }
  const rows = group.copies.map((copy, index) => {
    const placement = placementOf(group, index, copy.id)

    return archived ? (
      <ArchivedCopyRow
        key={copy.id}
        copy={copy}
        placement={placement}
        title={group.work.title}
        actions={actions}
      />
    ) : (
      <CopyRow
        key={copy.id}
        copy={copy}
        placement={placement}
        book={book}
        actions={actions}
        onSaved={onSaved}
      />
    )
  })

  return (
    <ShelfCard
      group={group}
      href={groupHref(group)}
      place={groupPlace(places, group.counts)}
      {...(group.copies.length === 1 ? { corner: rows } : { copies: rows })}
      footer={<ShelfReadingStatus workId={group.work.id} title={group.work.title} />}
    />
  )
}
