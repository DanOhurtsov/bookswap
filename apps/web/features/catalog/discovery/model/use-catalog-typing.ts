'use client'

import { useEffect, useRef, useState } from 'react'
import { CATALOG_LIMITS, catalogQuerySchema } from '@bookswap/shared'

/** Pause after the last change of the text before the catalog is searched for it. */
export const CATALOG_TYPING_DELAY_MS = 300

/** NFC, runs of whitespace collapsed, edges trimmed: «жадан », «жадан» and «жадан  » are one query. */
export function normalizeCatalogQuery(text: string): string {
  return text.normalize('NFC').replace(/\s+/gu, ' ').trim()
}

/** Said beside the field: the schema's own `max` carries no Ukrainian message. */
export const CATALOG_QUERY_TOO_LONG = `Запит задовгий: не більше ${String(CATALOG_LIMITS.queryMax)} символів.`

export type CatalogQueryCheck =
  { ok: true; query: string } | { ok: false; reason: 'short' | 'long'; message: string }

/**
 * Whether the catalog can be searched for `normalized` — one check for Enter and for typing, by the
 * schema the API validates `q` with. Typing only waits on a short text; a long one is said at once.
 */
export function checkCatalogQuery(normalized: string): CatalogQueryCheck {
  const parsed = catalogQuerySchema.safeParse({ q: normalized })

  if (parsed.success) return { ok: true, query: parsed.data.q }

  const [issue] = parsed.error.issues

  return issue?.code === 'too_big'
    ? { ok: false, reason: 'long', message: CATALOG_QUERY_TOO_LONG }
    : { ok: false, reason: 'short', message: issue?.message ?? '' }
}

export interface CatalogTypingInput {
  /** `q` of the address: the search on screen. */
  submitted: string
  /** Typing paused on a query of two characters or more: show its first page. */
  onSearch: (query: string) => void
  /** Typing emptied the field: back to the overview. */
  onClear: () => void
}

export interface CatalogTyping {
  draft: string
  setDraft: (text: string) => void
  /** The draft, normalized: what Enter searches. */
  normalized: string
  /**
   * The draft is over the length the API accepts: said beside the field, and nothing is searched —
   * the address and the results on screen stay — until it is short enough again.
   */
  tooLong: string | undefined
  /** Props for the `<input>`: no search starts while an IME composes a word. */
  composition: {
    onCompositionStart: () => void
    onCompositionEnd: () => void
  }
  /** Whether an IME is composing: its Enter confirms a word and must not search. */
  isComposing: () => boolean
  /** Drops the pending search — before an explicit one (Enter, ✕, the scanner). */
  cancel: () => void
}

/**
 * The search field of `/catalog`: WHEN typing searches. Nothing below two characters or above the
 * API's limit (`checkCatalogQuery`); in between, the search runs `CATALOG_TYPING_DELAY_MS` after the
 * last change of the text; emptying the field returns to the overview after the same pause. No timer
 * runs while an IME composes; `compositionend` starts one for the finished word.
 *
 * The field follows the address it did not write — Back/Forward, a link, the scanner — and keeps what
 * is typed when the address is the search typing itself wrote.
 */
export function useCatalogTyping({
  submitted,
  onSearch,
  onClear,
}: CatalogTypingInput): CatalogTyping {
  const [draft, setDraft] = useState(submitted)
  const [followed, setFollowed] = useState(submitted)
  const [composing, setComposing] = useState(false)
  const composingNow = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const latest = useRef({ submitted, onSearch, onClear })
  const normalized = normalizeCatalogQuery(draft)
  const check = checkCatalogQuery(normalized)
  const searchable = normalized === '' || check.ok

  useEffect(() => {
    latest.current = { submitted, onSearch, onClear }
  })

  // The address changed to a query the field does not hold: someone else wrote it. Adopted during
  // render, so the field never shows the old text over the new results.
  if (submitted !== followed) {
    setFollowed(submitted)
    if (normalizeCatalogQuery(submitted) !== normalized) setDraft(submitted)
  }

  useEffect(() => {
    if (composing) return
    if (normalized === normalizeCatalogQuery(latest.current.submitted)) return
    // A new text drops the timer of the old one (the cleanup below): one too short or too long
    // starts none, so the search on screen stays until the text can be searched again.
    if (!searchable) return

    timer.current = setTimeout(() => {
      const current = latest.current

      if (normalized === normalizeCatalogQuery(current.submitted)) return
      if (normalized === '') current.onClear()
      else current.onSearch(normalized)
    }, CATALOG_TYPING_DELAY_MS)

    return () => {
      clearTimeout(timer.current)
    }
  }, [normalized, composing, searchable])

  return {
    draft,
    setDraft,
    normalized,
    tooLong: !check.ok && check.reason === 'long' ? check.message : undefined,
    composition: {
      onCompositionStart: () => {
        composingNow.current = true
        setComposing(true)
      },
      onCompositionEnd: () => {
        composingNow.current = false
        setComposing(false)
      },
    },
    isComposing: () => composingNow.current,
    cancel: () => {
      clearTimeout(timer.current)
    },
  }
}
