'use client'

import { CATALOG_LIMITS } from '@bookswap/shared'
import { PlusIcon, Trash2Icon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import type { ManualDraft } from '../model/use-manual-draft'

type ManualAuthorsFieldProps = {
  draft: ManualDraft
}

function rowId(index: number): string {
  return `manual-author-${String(index)}`
}

/**
 * The authors: one field per name, in the order typed. Rows are added and removed here; a blank row is
 * not an author (`buildManualTarget` drops it), so the field is optional. A comma inside a name is part
 * of it («Толкін, Дж. Р. Р.» is one author): only a row makes another author.
 *
 * A name is a `<textarea>` that grows with its text (`field-sizing: content`, globals.css): a long name
 * wraps and stays readable whole, where a one-line input would hide all but its visible part. It is
 * still one line of data — a line break is typed or pasted as a space, and Enter submits the form as
 * in any other field.
 */
export function ManualAuthorsField({ draft }: ManualAuthorsFieldProps) {
  const { authors } = draft.values
  const error = draft.errors.authors
  // Adding or removing a row moves focus into the list: the pressed button is gone or far away.
  const focusRow = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (focusRow.current === undefined) return

    document.getElementById(rowId(focusRow.current))?.focus()
    focusRow.current = undefined
  }, [authors.length])

  function setAuthors(next: string[], focus?: number): void {
    focusRow.current = focus
    draft.change('authors', next)
  }

  return (
    <div className="field manual-authors">
      <label htmlFor={rowId(0)}>Автор</label>
      {authors.map((name, index) => (
        // The rows are positions in one controlled list typed by hand: a row's identity is its place.
        <div key={index} className="manual-authors__row">
          <textarea
            id={rowId(index)}
            aria-label={index === 0 ? 'Автор' : `Автор ${String(index + 1)}`}
            rows={1}
            autoComplete="off"
            spellCheck={false}
            placeholder="Ім’я та прізвище"
            value={name}
            {...(error === undefined
              ? {}
              : { 'aria-invalid': true, 'aria-describedby': 'manual-authors-error' })}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.nativeEvent.isComposing) return

              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }}
            onChange={(event) => {
              const typed = event.target.value.replace(/[\r\n]+/g, ' ')

              setAuthors(authors.map((current, position) => (position === index ? typed : current)))
            }}
          />
          {authors.length > 1 && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="manual-icon-button"
              aria-label={`Прибрати автора ${String(index + 1)}`}
              title="Прибрати"
              onClick={() => {
                setAuthors(
                  authors.filter((_, position) => position !== index),
                  Math.min(index, authors.length - 2),
                )
              }}
            >
              <Trash2Icon aria-hidden="true" />
            </Button>
          )}
        </div>
      ))}
      {authors.length < CATALOG_LIMITS.authorsMax && (
        <Button
          type="button"
          variant="unstyled"
          className="manual-link-button"
          onClick={() => {
            setAuthors([...authors, ''], authors.length)
          }}
        >
          <PlusIcon aria-hidden="true" />
          Додати автора
        </Button>
      )}
      {error !== undefined && (
        <p className="field__error" id="manual-authors-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
