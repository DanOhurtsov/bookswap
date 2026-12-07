'use client'

import { TriangleAlertIcon } from 'lucide-react'
import type { ImportFailure } from '../model/import-draft-state'

type ImportRefreshNoticeProps = {
  failure: ImportFailure
  onRetry: () => void
}

/**
 * A re-read of the draft failed while the draft is still on screen.
 *
 * Same distinction 8e-3 draws with `RefreshNotice`: "could not refresh" is not
 * "could not save", and it must not be dressed as a fatal error — nothing was
 * lost, the rows are simply older than the server's. Hence the canvas notice in
 * amber, not in red. Critically, it is a notice *beside* the draft rather than a
 * replacement for it: the screen it would replace may be holding a half-typed
 * correction.
 *
 * Retrying here re-runs the GET only. A PATCH is never repeated on the user's
 * behalf (R7a).
 */
export function ImportRefreshNotice({ failure, onRetry }: ImportRefreshNoticeProps) {
  return (
    <div className="import-alert import-alert--warn" role="status">
      <TriangleAlertIcon aria-hidden="true" className="import-alert__icon" />
      <div className="import-alert__body">
        <p className="import-alert__title">
          Не вдалося оновити чернетку
          {'message' in failure ? `: ${failure.message}` : '.'}
        </p>
        <p>Показано останній відомий стан. Нічого з ваших змін не втрачено.</p>
        <div className="import-alert__actions">
          <button
            type="button"
            data-ui="button"
            className="import-button import-button--small"
            onClick={onRetry}
          >
            Оновити чернетку
          </button>
        </div>
      </div>
    </div>
  )
}
