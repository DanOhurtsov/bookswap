'use client'

import { useLayoutEffect, useRef, type FocusEvent } from 'react'

/**
 * The results keep the keyboard focus on the page. A list read again can take away the element that
 * held it — the line of a copy no longer listed, «Повторити» once a read succeeds — and the browser then
 * drops the focus to the top of the page; it goes to the results instead. Focus already moved elsewhere
 * (to an element that is still on the page) stays where it was moved.
 */
export function useFocusKeptInResults() {
  const results = useRef<HTMLElement>(null)
  const lastFocused = useRef<Element>(null)

  // After every render of the search, since any of them may replace the list; before paint, so the
  // focus is never seen on the body.
  useLayoutEffect(() => {
    const last = lastFocused.current

    if (last === null || last.isConnected) return
    lastFocused.current = null
    if (document.activeElement === null || document.activeElement === document.body) {
      results.current?.focus()
    }
  })

  return {
    ref: results,
    onFocus: (event: FocusEvent<HTMLElement>) => {
      if (event.target instanceof Element) lastFocused.current = event.target
    },
  }
}
