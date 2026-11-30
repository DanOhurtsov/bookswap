'use client'

import { useState } from 'react'
import { libraryQueryRequestSchema, type LibraryQueryRequest } from '@bookswap/shared'
import { validate, type FieldErrors } from '@/app/lib/validation'

interface LibraryFiltersOptions {
  /** What the address says is applied. The status and the language are shown straight from it. */
  applied: LibraryQueryRequest
  /** A valid set of filters is applied by handing it back; the caller writes it to the address. */
  onApply: (filters: LibraryQueryRequest) => void
}

export interface LibraryFilters {
  /** What the shelf is read with: the filters of the address. */
  applied: LibraryQueryRequest
  /** The search as typed. Only `submitSearch` turns it into the applied `q`. */
  query: string
  setQuery: (value: string) => void
  errors: FieldErrors
  /** Enter: trims and validates the typed search, then applies it with the other filters. */
  submitSearch: () => void
  /** «×»: empties the field and drops the applied search; the status and the language stay. */
  clearSearch: () => void
  /**
   * A status or a language, applied as soon as it is picked, with the search that is applied —
   * not with what is typed: a draft that was never submitted (even an invalid one-letter one) does
   * not ride along, and it stays in the field.
   */
  selectStatus: (status: string) => void
  selectLang: (lang: string) => void
  /**
   * «Скинути пошук і фільтри»: empties the field and its error, and drops the search, the status and
   * the language in one apply — also when no search was applied, so a typed draft never outlives it.
   */
  resetFilters: () => void
}

type Filter = keyof LibraryQueryRequest

function without(errors: FieldErrors, fields: readonly Filter[]): FieldErrors {
  return Object.fromEntries(
    Object.entries(errors).filter(([field]) => !fields.includes(field as Filter)),
  )
}

/**
 * The own-shelf filter form (BS-135). The search has a draft of its own, because it applies on Enter;
 * the status and the language have none, because they apply on choice — so they are always what the
 * address says, after a link, «назад» or «вперед» as much as after a pick.
 */
export function useLibraryFilters({ applied, onApply }: LibraryFiltersOptions): LibraryFilters {
  const appliedQuery = applied.q ?? ''
  const [query, setQuery] = useState(appliedQuery)
  const [errors, setErrors] = useState<FieldErrors>({})

  // When the applied search changes under the form (back, forward, a link, or our own submit, which
  // trims what was typed), the field is set to it. Only the search: a status or a language picked
  // beside a typed draft must not wipe it. This is the one place the field is set from outside, so
  // it is adjusted while rendering rather than in an effect, which would paint the old text for one
  // frame.
  const [syncedQuery, setSyncedQuery] = useState(appliedQuery)

  if (syncedQuery !== appliedQuery) {
    setSyncedQuery(appliedQuery)
    setQuery(appliedQuery)
    setErrors((current) => without(current, ['q']))
  }

  /** Validates `applied` with `change` over it; only the changed fields' errors are touched. */
  function applyChange(change: Partial<Record<Filter, string | undefined>>): boolean {
    const fields = Object.keys(change) as Filter[]
    const result = validate(libraryQueryRequestSchema, { ...applied, ...change })

    if (!result.ok) {
      setErrors((current) => ({ ...without(current, fields), ...result.errors }))
      return false
    }

    setErrors((current) => without(current, fields))
    onApply(result.data)

    return true
  }

  return {
    applied,
    query,
    setQuery,
    errors,
    submitSearch: () => {
      const trimmed = query.trim()

      if (applyChange({ q: trimmed === '' ? undefined : trimmed })) setQuery(trimmed)
    },
    clearSearch: () => {
      setQuery('')
      applyChange({ q: undefined })
    },
    selectStatus: (status) => {
      applyChange({ status: status === '' ? undefined : status })
    },
    selectLang: (lang) => {
      applyChange({ lang: lang.trim() === '' ? undefined : lang })
    },
    resetFilters: () => {
      setQuery('')
      setErrors({})
      onApply({})
    },
  }
}
