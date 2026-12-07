'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useMemo } from 'react'
import type { LibraryImportDraftResponse } from '@bookswap/shared'
import { ActivationChecklist } from '@/features/library/activation/index.client'
import {
  rowsAwaitingRetry,
  selectImportRows,
  IMPORT_ROW_FILTERS,
  type ImportRowFilter,
} from '../model/import-draft-state'
import { draftLede, shownRowsLabel } from '../model/import-draft-view'
import { useLibraryImportDraft } from '../model/use-library-import-draft'
import { ImportCommitBar } from './ImportCommitBar'
import { ImportDraftFilters } from './ImportDraftFilters'
import { ImportFailureNotice } from './ImportFailureNotice'
import { ImportRefreshNotice } from './ImportRefreshNotice'
import { ImportDraftPending, ImportReviewFrame } from './ImportReviewFrame'
import { ImportRowCard } from './ImportRowCard'

type CsvImportDraftProps = {
  importId: string
}

const FILTER_PARAM = 'rows'

/**
 * Stage 8f-3, drawn after canvas «Imports Page upd»: the review screen of one import draft.
 *
 * Everything on it comes from the single canonical query
 * `['library-import', importId]` (R12) — the counts, the readiness bar and the
 * rows are one document, so the table and the bar cannot disagree. The filter
 * is a view over that document, not a query of its own.
 */
export function CsvImportDraft({ importId }: CsvImportDraftProps) {
  const state = useLibraryImportDraft(importId)
  const router = useRouter()
  const searchParams = useSearchParams()
  const filter = toFilter(searchParams.get(FILTER_PARAM))

  if (state.isLoading) return <ImportDraftPending />

  // Only when there is nothing left to show, or no right to show it. A failed
  // REFRESH over a draft that is already on screen is reported beside it
  // (`ImportRefreshNotice`) rather than replacing it: unmounting here would take
  // an open edit form — and everything typed into it — down with the notice.
  if (state.loadFailure !== undefined) {
    return (
      <ImportReviewFrame>
        <ImportFailureNotice failure={state.loadFailure} onRetry={state.refresh} />
      </ImportReviewFrame>
    )
  }

  if (state.draft === undefined) {
    return (
      <ImportReviewFrame>
        <p className="empty">Чернетки немає.</p>
      </ImportReviewFrame>
    )
  }

  if (state.draft.import.status === 'COMMITTED') {
    return (
      <ImportReviewFrame>
        <CommittedNotice draft={state.draft} />
      </ImportReviewFrame>
    )
  }

  function changeFilter(next: ImportRowFilter): void {
    // §3.8: the open tab lives in the URL, so reloading or sharing the link
    // brings the same view back.
    const params = new URLSearchParams(searchParams.toString())

    params.set(FILTER_PARAM, next)
    router.replace(`/library/imports/${importId}?${params.toString()}`, { scroll: false })
  }

  return (
    <ImportReviewFrame
      lede={draftLede(state.draft)}
      actions={
        <Link className="import-button" href="/library/imports">
          Надіслати інший файл
        </Link>
      }
    >
      <DraftBody draft={state.draft} filter={filter} state={state} onFilterChange={changeFilter} />
    </ImportReviewFrame>
  )
}

type DraftBodyProps = {
  draft: LibraryImportDraftResponse
  filter: ImportRowFilter
  state: ReturnType<typeof useLibraryImportDraft>
  onFilterChange: (filter: ImportRowFilter) => void
}

function DraftBody({ draft, filter, state, onFilterChange }: DraftBodyProps) {
  const rows = useMemo(() => selectImportRows(draft, filter), [draft, filter])
  // Rows the refused commit named. Derived from the failure, not from the rows
  // themselves: the server refused on grounds the draft cannot see.
  const awaitingRetry = useMemo(() => rowsAwaitingRetry(state.commitFailure), [state.commitFailure])

  return (
    <>
      {state.refreshFailure !== undefined && (
        <ImportRefreshNotice failure={state.refreshFailure} onRetry={state.refresh} />
      )}

      <ImportDraftFilters draft={draft} filter={filter} onFilterChange={onFilterChange} />

      {rows.length === 0 ? (
        <p className="import-empty">{emptyMessage(filter)}</p>
      ) : (
        <div className="import-table">
          {/* The column heads only label what the eye sees; each row names its own parts. */}
          <div className="import-table__head" aria-hidden="true">
            <span>№</span>
            <span>Книжка</span>
            <span className="import-table__isbn">ISBN</span>
            <span>Результат</span>
          </div>
          <ul className="import-rows" aria-label="Рядки імпорту">
            {rows.map((row) => (
              <ImportRowCard
                key={row.rowNumber}
                row={row}
                isBusy={state.isMutating}
                isPending={state.pendingRowNumber === row.rowNumber}
                failure={state.failedRowNumber === row.rowNumber ? state.actionFailure : undefined}
                confirmed={
                  state.lastConfirmed?.rowNumber === row.rowNumber ? state.lastConfirmed : undefined
                }
                canReapply={state.isDraftCurrent}
                awaitsRetry={awaitingRetry.has(row.rowNumber)}
                onAction={(request) => {
                  state.runRowAction({ rowNumber: row.rowNumber, request })
                }}
              />
            ))}
          </ul>
        </div>
      )}

      {rows.length > 0 && (
        <p className="import-shown">{shownRowsLabel(rows.length, draft.import.rowCount)}</p>
      )}

      <ImportCommitBar
        draft={draft}
        isCommitting={state.isCommitting}
        failure={state.commitFailure}
        onCommit={state.commit}
      />
    </>
  )
}

function CommittedNotice({ draft }: { draft: LibraryImportDraftResponse }) {
  return (
    <div className="status status--ok" role="status">
      <p>
        Цей імпорт уже завершено
        {draft.import.createdCopyCount === null
          ? '.'
          : `: додано примірників — ${String(draft.import.createdCopyCount)}.`}
      </p>

      {/* Stage 8h-2 (R11): the commit invalidated `['activation']`, so this is
          the count after the import, not the one from before it. */}
      <ActivationChecklist />

      <p className="form__aside">
        <Link href="/library" className="link-underline">
          До бібліотеки
        </Link>
      </p>
    </div>
  )
}

function emptyMessage(filter: ImportRowFilter): string {
  switch (filter) {
    case 'attention':
      return 'Рядків, що потребують уваги, немає.'
    case 'ready':
      return 'Готових рядків поки немає.'
    case 'skipped':
      return 'Пропущених рядків немає.'
    case 'all':
      return 'У чернетці немає рядків.'
  }
}

function toFilter(value: string | null): ImportRowFilter {
  return IMPORT_ROW_FILTERS.find((filter) => filter === value) ?? 'all'
}
