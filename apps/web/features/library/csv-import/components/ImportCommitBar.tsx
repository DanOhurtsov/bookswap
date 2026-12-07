'use client'

import { LoaderCircleIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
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
  const buttonRef = useRef<HTMLButtonElement>(null)
  const errorRef = useRef<HTMLParagraphElement>(null)
  const pressed = useRef(false)

  // The button is disabled while the commit runs, and Chromium drops focus from a disabled button.
  // A commit that succeeds takes this bar away (the done screen takes focus); one that fails
  // returns focus here — to the button if it can be pressed again, else to why it cannot.
  useEffect(() => {
    if (isCommitting || !pressed.current) return
    pressed.current = false

    if (document.activeElement !== null && document.activeElement !== document.body) return

    const button = buttonRef.current

    ;(button !== null && !button.disabled ? button : errorRef.current)?.focus()
  }, [isCommitting])

  return (
    <>
      {/* Sticky from a tablet up, so it is a child of the page column itself: a sticky box only
          travels inside its parent, and a wrapper would pin it to the bottom of the page. */}
      <section className="import-commit" aria-label="Імпорт">
        <div className="import-commit__main">
          <div className="import-commit__text">
            <p className="import-commit__title">{view.title}</p>
            <p className="import-commit__detail">{view.detail}</p>
            {/* Present from the start, so the change is announced; empty, it takes no room. No
                percentage: the commit is one transaction, with no partial progress to report.
                No `aria-busy` around it either — a reader may hold back a busy region's news. */}
            <p className="import-commit__progress" role="status">
              {isCommitting ? 'Імпортуємо…' : ''}
            </p>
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
            ref={buttonRef}
            onClick={() => {
              pressed.current = true
              onCommit()
            }}
          >
            {isCommitting && (
              <LoaderCircleIcon aria-hidden="true" className="motion-safe:animate-spin" />
            )}
            Імпортувати до бібліотеки
          </button>
        </div>

        {failure !== undefined && (
          <p className="import-commit__error" role="alert" tabIndex={-1} ref={errorRef}>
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
