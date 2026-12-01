'use client'

import { LoaderCircleIcon } from 'lucide-react'
import dynamic from 'next/dynamic'
import { TextField } from '@/components/Form/FormFields'
import { Button } from '@/components/ui/button'
import { loadBarcodeScannerPanel } from '../lib/load-barcode-scanner-panel'
import type { IsbnAutofill } from '../model/use-isbn-autofill'
import type { ManualDraft } from '../model/use-manual-draft'
import { ManualAuthorsField } from './ManualAuthorsField'

/** The same scanner as in search: loaded lazily, and only after an explicit press. */
const BarcodeScannerPanel = dynamic(loadBarcodeScannerPanel, { ssr: false })

type ManualBookSectionProps = {
  draft: ManualDraft
  autofill: IsbnAutofill
  /** An existing work: its title is fixed and no author is asked for. */
  presetTitle: string | undefined
}

/** «Книжка»: the ISBN that can fill the rest, then the title and the authors. */
export function ManualBookSection({ draft, autofill, presetTitle }: ManualBookSectionProps) {
  return (
    <section className="manual-add__card" aria-labelledby="manual-book-heading">
      <h2 id="manual-book-heading">Книжка</h2>
      <ManualIsbnField draft={draft} autofill={autofill} />
      {presetTitle === undefined ? (
        <>
          <TextField
            id="manual-title"
            label="Назва"
            required
            autoComplete="off"
            placeholder="Наприклад, «Маруся Чурай»"
            value={draft.values.title}
            {...(draft.errors.title === undefined ? {} : { error: draft.errors.title })}
            onChange={(event) => {
              draft.change('title', event.target.value)
            }}
          />
          <ManualAuthorsField draft={draft} />
        </>
      ) : (
        <p className="manual-add__preset">
          Твір: <strong>{presetTitle}</strong>. Додаємо його видання.
        </p>
      )}
    </section>
  )
}

type ManualIsbnFieldProps = Pick<ManualBookSectionProps, 'draft' | 'autofill'>

/**
 * ISBN-13 with «Заповнити за ISBN» and the scanner beside it. A scan only puts the ISBN into the draft;
 * the lookup only fills empty fields. Neither adds a book.
 */
function ManualIsbnField({ draft, autofill }: ManualIsbnFieldProps) {
  const { outcome } = autofill
  // Only a malformed ISBN is the field's error; what the lookup found (or didn't) is a note under it.
  const error = draft.errors.isbn ?? (outcome?.kind === 'invalidIsbn' ? outcome.message : undefined)
  const note = outcome?.kind === 'invalidIsbn' ? undefined : outcome
  const describedBy = [
    'manual-isbn-hint',
    error === undefined ? undefined : 'manual-isbn-error',
    note === undefined ? undefined : 'manual-isbn-status',
  ]
    .filter((id) => id !== undefined)
    .join(' ')

  return (
    <div className="field manual-isbn">
      <label htmlFor="manual-isbn">ISBN-13</label>
      <div className="manual-isbn__row">
        <input
          id="manual-isbn"
          inputMode="numeric"
          autoComplete="off"
          placeholder="978-…"
          value={draft.values.isbn}
          aria-describedby={describedBy}
          aria-invalid={error === undefined ? undefined : true}
          onChange={(event) => {
            draft.change('isbn', event.target.value)
          }}
        />
        <Button
          type="button"
          variant="unstyled"
          className="manual-button manual-button--secondary"
          aria-busy={autofill.isLoading}
          onClick={autofill.run}
        >
          {autofill.isLoading && <LoaderCircleIcon aria-hidden="true" className="manual-spin" />}
          Заповнити за ISBN
        </Button>
        <BarcodeScannerPanel
          variant="ghost"
          onValidIsbn={(isbn) => {
            draft.change('isbn', isbn)
          }}
        />
      </div>
      <p className="field__hint" id="manual-isbn-hint">
        Необов’язково. Дефіси можна лишити. «Заповнити за ISBN» підставить у порожні поля те, що
        знають зовнішні джерела.
      </p>
      {error !== undefined && (
        <p className="field__error" id="manual-isbn-error" role="alert">
          {error}
        </p>
      )}
      {note !== undefined && (
        <p
          className="manual-isbn__status"
          id="manual-isbn-status"
          role="status"
          data-kind={note.kind}
        >
          {note.message}
        </p>
      )}
    </div>
  )
}
