'use client'

import { LoaderCircleIcon } from 'lucide-react'
import type { LibraryImportDraftResponse } from '@bookswap/shared'
import type { ImportFailure } from '../model/import-draft-state'
import { commitBarView } from '../model/import-draft-view'

type ImportCommitBarProps = {
  draft: LibraryImportDraftResponse
  isCommitting: boolean
  failure: ImportFailure | undefined
  onCommit: () => void
}

const HINT_ID = 'import-commit-hint'

/**
 * Stage 8g, drawn as the canvas's action bar: what the server says about this draft — and only
 * what it says (see `commitBarView`) — and the one action that turns it into books.
 *
 * The canvas's «Зберегти як чернетку» is not here: the draft is already kept server-side for
 * 24 hours under its own URL, and a button that pretends to save it would do nothing.
 */
export function ImportCommitBar({ draft, isCommitting, failure, onCommit }: ImportCommitBarProps) {
  const view = commitBarView(draft)

  return (
    <>
      {/* Sticky from a tablet up, so it is a child of the page column itself: a sticky box only
          travels inside its parent, and a wrapper would pin it to the bottom of the page. */}
      <section className="import-commit" aria-label="Імпорт">
        <div className="import-commit__main">
          <div className="import-commit__text">
            <p className="import-commit__title">{view.title}</p>
            <p className="import-commit__detail">{view.detail}</p>
          </div>

          <button
            type="button"
            data-ui="button"
            className="import-button import-button--primary"
            // Disabled while a commit is in flight as well: the hook refuses a
            // second one synchronously anyway, but a button that still looks
            // pressable during a 500-copy import invites the click it will drop.
            disabled={!view.isReady || isCommitting}
            aria-describedby={HINT_ID}
            onClick={onCommit}
          >
            {isCommitting && (
              <LoaderCircleIcon aria-hidden="true" className="motion-safe:animate-spin" />
            )}
            Імпортувати до бібліотеки
          </button>
        </div>

        {failure !== undefined && (
          <p className="import-commit__error" role="alert">
            {failureMessage(failure)}
          </p>
        )}
      </section>

      <p className="import-commit__hint" id={HINT_ID}>
        Книжки додаються однією дією: або всі готові рядки, або жодного. Повторне натискання не
        створить других примірників. Чернетка зберігається 24 години, і до неї можна повернутися за
        цим посиланням.
      </p>
    </>
  )
}

function failureMessage(failure: ImportFailure): string {
  switch (failure.kind) {
    case 'not-ready':
    case 'rate-limited':
    case 'file':
    case 'other':
      return failure.message
    case 'conflict':
      return 'Чернетка змінилася після того, як ви її прочитали. Перечитайте її й повторіть імпорт.'
    default:
      return 'Імпорт не вдався. Спробуйте ще раз.'
  }
}
