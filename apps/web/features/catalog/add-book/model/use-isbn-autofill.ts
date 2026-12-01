'use client'

import { isValidIsbn13, normalizeIsbn13 } from '@bookswap/shared'
import { useEffect, useRef, useState } from 'react'
import { describeAddBookError } from '@/app/lib/catalog-errors'
import { lookupIsbn } from '../api/add-search'
import { isbnAutofillMessage, isbnAutofillOf } from './isbn-autofill'
import { MANUAL_ISBN_ERROR } from './manual-form'
import type { ManualDraft } from './use-manual-draft'

/**
 * What the last «Заповнити за ISBN» came to. Only `invalidIsbn` is a mistake in the input (the field is
 * marked invalid); the others say what the lookup did, and the form stays as fillable and as savable as
 * before: an empty ISBN is allowed, and an ISBN the sources don't know is still a valid one.
 * - `emptyIsbn`: nothing to look up — a hint, no request.
 * - `invalidIsbn`: not an ISBN-13 — no request.
 * - `lookupFailed`: a valid ISBN the sources don't know, or the sources didn't answer.
 * - `filled`: the record's values went into the empty fields.
 */
export type IsbnAutofillKind = 'emptyIsbn' | 'invalidIsbn' | 'lookupFailed' | 'filled'

export type IsbnAutofillOutcome = { kind: IsbnAutofillKind; message: string }

/** The outcome, for the ISBN text it was asked with. */
type Outcome = IsbnAutofillOutcome & { isbn: string }

export interface IsbnAutofill {
  isLoading: boolean
  /** What happened for the ISBN now in the field; a changed ISBN makes an older answer silent. */
  outcome: IsbnAutofillOutcome | undefined
  /** Asks the existing exact lookup (`GET /catalog/lookup`) and fills only the empty fields. */
  run: () => void
}

/**
 * «Заповнити за ISBN» of the manual form. It reads; it never adds a book. The form is locked while the
 * answer is on its way (`isLoading`), so the values it fills are still the ones it was asked with.
 */
export function useIsbnAutofill(
  draft: Pick<ManualDraft, 'values' | 'fill'>,
  hasPresetWork: boolean,
): IsbnAutofill {
  const [isLoading, setLoading] = useState(false)
  const [outcome, setOutcome] = useState<Outcome>()
  const controller = useRef<AbortController | undefined>(undefined)

  // A request is an external system: leaving the form drops its answer.
  useEffect(
    () => () => {
      controller.current?.abort()
    },
    [],
  )

  async function lookUp(isbn: string): Promise<void> {
    const text = isbn.trim()

    if (text === '') {
      setOutcome({ isbn, kind: 'emptyIsbn', message: 'Введіть ISBN, щоб заповнити дані.' })

      return
    }

    const normalized = normalizeIsbn13(text)

    if (!isValidIsbn13(normalized)) {
      setOutcome({ isbn, kind: 'invalidIsbn', message: MANUAL_ISBN_ERROR })

      return
    }

    const values = draft.values
    const current = new AbortController()

    controller.current?.abort()
    controller.current = current
    setLoading(true)

    try {
      const record = await lookupIsbn(normalized, current.signal)

      if (current.signal.aborted) return

      const { patch, filled } = isbnAutofillOf(values, record, hasPresetWork)

      draft.fill(patch)
      setOutcome({ isbn, kind: 'filled', message: isbnAutofillMessage(filled) })
    } catch (error) {
      if (current.signal.aborted) return

      setOutcome({ isbn, kind: 'lookupFailed', message: describeAddBookError(error) })
    } finally {
      if (!current.signal.aborted) setLoading(false)
    }
  }

  return {
    isLoading,
    outcome:
      outcome === undefined || outcome.isbn !== draft.values.isbn
        ? undefined
        : { kind: outcome.kind, message: outcome.message },
    run: () => {
      void lookUp(draft.values.isbn)
    },
  }
}
