'use client'

import { useRef, useState } from 'react'
import type {
  LibraryImportRejectedCells,
  LibraryImportRowError,
  LibraryImportRowPatchRequest,
  LibraryImportRowResponse,
} from '@bookswap/shared'
import { cn } from '@/lib/utils'
import type { ImportFailure } from '../model/import-draft-state'
import { importRowView } from '../model/import-draft-view'
import type { ConfirmedRowAction } from '../model/use-library-import-draft'
import {
  IMPORT_CATALOG_RETRY_LABEL,
  IMPORT_LOOKUP_RETRY_LABEL,
  describeRejectedCell,
  describeRowError,
} from '../model/import-labels'
import { ImportFailureNotice } from './ImportFailureNotice'
import { ImportRowChooser } from './ImportRowChooser'
import { ImportRowEditForm } from './ImportRowEditForm'

type ImportRowCardProps = {
  row: LibraryImportRowResponse
  /** Any action on this draft is in flight — one at a time, draft-wide. */
  isBusy: boolean
  isPending: boolean
  failure: ImportFailure | undefined
  /** This row's most recently confirmed action — already filtered to this row. */
  confirmed: ConfirmedRowAction | undefined
  canReapply: boolean
  /**
   * 8g: the last commit named this row as one the catalog moved under
   * (`EDITION_APPEARED`/`WORK_MERGED`). Such a row is still `READY_*` and has no
   * error of its own, so without this it would offer no way forward at all.
   */
  awaitsRetry: boolean
  onAction: (request: LibraryImportRowPatchRequest) => void
}

type OpenPanel = 'edit' | 'choose' | undefined

/**
 * Stage 8f-3, drawn after canvas «Imports Page upd»: one row of the review.
 *
 * A row of the table from a tablet up, a card of its own on a phone — one markup, laid out by CSS,
 * so 200 rows read without sideways scrolling at any width. Compact by default and detailed on
 * demand: 200 open forms would not be usable. The status is spelled out in words next to its
 * colour, and every error is a sentence rather than a code.
 */
export function ImportRowCard({
  row,
  isBusy,
  isPending,
  failure,
  confirmed,
  canReapply,
  awaitsRetry,
  onAction,
}: ImportRowCardProps) {
  const [panel, setPanel] = useState<OpenPanel>()
  const editRef = useRef<HTMLButtonElement>(null)
  const chooseRef = useRef<HTMLButtonElement>(null)
  const view = importRowView(row)
  // Not `-title`: the edit form names its fields `import-row-N-<column>`, and `title` is a column.
  const titleId = `import-row-${String(row.rowNumber)}-book`

  const ambiguous = row.errors.find((error) => error.code === 'AMBIGUOUS_CATALOG_MATCH')
  const lookupFailed = row.errors.some((error) => error.code === 'LOOKUP_UNAVAILABLE')
  // `canReapply` guards the catalog case specifically: re-resolving needs the
  // row version from a draft that has actually been re-read, and after a
  // refused commit that re-read is still on its way.
  const retryable = lookupFailed || (awaitsRetry && canReapply)
  const hasConflict = failure?.kind === 'conflict'
  // A row that needs nothing gets quiet actions, so the ones that do need a hand stand out.
  const isSettled = view.tone === 'ready' || view.tone === 'new' || view.tone === 'skipped'
  const actionClass = cn(
    'import-button import-button--small',
    isSettled && 'import-row__quiet-action',
  )

  function close(focus: HTMLButtonElement | null): void {
    setPanel(undefined)
    focus?.focus()
  }

  return (
    <li className={cn('import-row', `import-row--${view.tone}`)} data-row-number={row.rowNumber}>
      <span className="sr-only">Рядок {row.rowNumber}</span>
      <span className="import-row__number" aria-hidden="true">
        {row.rowNumber}
      </span>

      <div className="import-row__book">
        <p className="import-row__title" id={titleId}>
          {view.title}
        </p>
        <p className="import-row__meta">
          {view.authors}
          {view.copies !== undefined && ` · ${view.copies}`}
        </p>
        {view.note !== undefined && <p className="import-row__meta">Нотатка: {view.note}</p>}
      </div>

      {/* Label and value in one element: the tablet hides the column, and both go together. */}
      <span className="import-row__isbn">
        <span className="sr-only">ISBN </span>
        {view.isbn}
      </span>

      <span className="import-row__status">
        <span className={cn('import-pill', `import-pill--${view.tone}`)}>{view.status}</span>
      </span>

      {/* What is wrong comes before what to do about it, for the eye and for a screen reader. */}
      {row.errors.length > 0 && (
        <ul className="import-row__errors">
          {row.errors.map((error) => (
            <li key={error.code}>{describeError(error, row.rejectedCells)}</li>
          ))}
        </ul>
      )}

      <div className="import-row__actions">
        <button
          type="button"
          data-ui="button"
          ref={editRef}
          className={actionClass}
          aria-expanded={panel === 'edit'}
          aria-describedby={titleId}
          disabled={isBusy}
          onClick={() => {
            setPanel(panel === 'edit' ? undefined : 'edit')
          }}
        >
          Виправити
        </button>

        {ambiguous !== undefined && (
          <button
            type="button"
            data-ui="button"
            ref={chooseRef}
            className="import-button import-button--small"
            aria-expanded={panel === 'choose'}
            aria-describedby={titleId}
            disabled={isBusy}
            onClick={() => {
              setPanel(panel === 'choose' ? undefined : 'choose')
            }}
          >
            Обрати твір
          </button>
        )}

        {retryable && (
          <button
            type="button"
            data-ui="button"
            className="import-button import-button--small"
            aria-describedby={titleId}
            disabled={isBusy}
            onClick={() => {
              onAction({ action: 'RETRY', expectedRowVersion: row.rowVersion })
            }}
          >
            {lookupFailed ? IMPORT_LOOKUP_RETRY_LABEL : IMPORT_CATALOG_RETRY_LABEL}
          </button>
        )}

        {row.status === 'SKIPPED' ? (
          <button
            type="button"
            data-ui="button"
            className={actionClass}
            aria-describedby={titleId}
            disabled={isBusy}
            onClick={() => {
              onAction({ action: 'RESTORE', expectedRowVersion: row.rowVersion })
            }}
          >
            Повернути рядок
          </button>
        ) : (
          <button
            type="button"
            data-ui="button"
            className={actionClass}
            aria-describedby={titleId}
            disabled={isBusy}
            onClick={() => {
              onAction({ action: 'SKIP', expectedRowVersion: row.rowVersion })
            }}
          >
            Пропустити
          </button>
        )}

        {isPending && <span className="import-row__pending">Зберігаю…</span>}
      </div>

      {failure !== undefined && failure.kind !== 'conflict' && (
        <div className="import-row__extra">
          <ImportFailureNotice failure={failure} />
        </div>
      )}

      {panel === 'edit' && (
        <ImportRowEditForm
          row={row}
          isPending={isPending}
          hasConflict={hasConflict}
          confirmed={confirmed}
          canReapply={canReapply}
          onSubmit={({ cells, expectedRowVersion }) => {
            onAction({ action: 'EDIT', expectedRowVersion, cells })
          }}
          onClose={() => {
            close(editRef.current)
          }}
        />
      )}

      {panel === 'choose' && ambiguous?.code === 'AMBIGUOUS_CATALOG_MATCH' && (
        <ImportRowChooser
          row={row}
          candidates={ambiguous.candidates}
          isPending={isPending}
          hasConflict={hasConflict}
          confirmed={confirmed}
          canReapply={canReapply}
          onSubmit={({ workId, expectedRowVersion }) => {
            onAction({ action: 'CHOOSE', expectedRowVersion, workId })
          }}
          onClose={() => {
            close(chooseRef.current)
          }}
        />
      )}
    </li>
  )
}

/**
 * A field error whose cell the reader refused explains itself differently.
 *
 * "Некоректне значення" next to a cell that renders empty tells a person
 * nothing they can act on; what was in it, and that it has to be typed in, is
 * the whole of the useful answer.
 */
function describeError(error: LibraryImportRowError, rejected: LibraryImportRejectedCells): string {
  if (error.code !== 'INVALID_FIELD' && error.code !== 'INVALID_ISBN') {
    return describeRowError(error)
  }

  const reason = rejected[error.field]

  return reason === undefined ? describeRowError(error) : describeRejectedCell(error.field, reason)
}
