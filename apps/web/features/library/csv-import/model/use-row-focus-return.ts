'use client'

import { useCallback, useEffect, useRef } from 'react'

interface PendingReturn {
  rowNumber: number
  /** What had focus when the action started: the button pressed, or a field of an open form. */
  element: Element | null
}

/**
 * Where focus goes once a row action settles.
 *
 * Every row action disables every row button until the server answers, and Chromium blurs a
 * focused button the moment it becomes disabled. Without this, each fix or skip sent a keyboard
 * user back to the top of the page. So: back to the control that was pressed if it is still there
 * (a skipped row keeps its button, relabelled «Повернути рядок»), else to the row's first button,
 * else — the row has left the open filter — to the list, or to the empty message that replaced it.
 *
 * Focus that is somewhere real by then is left alone: the person has moved on.
 */
export function useRowFocusReturn(rows: readonly unknown[], isSettled: boolean) {
  const listRef = useRef<HTMLUListElement>(null)
  const emptyRef = useRef<HTMLParagraphElement>(null)
  const pending = useRef<PendingReturn | undefined>(undefined)

  /** Before the action runs — that is the last moment the pressed control still has focus. */
  const remember = useCallback((rowNumber: number) => {
    pending.current = { rowNumber, element: document.activeElement }
  }, [])

  // `rows` is a dependency so the target is looked for in the rows the answer left on screen.
  // TanStack writes the answer into the cache before it marks the mutation settled, so by the
  // render in which `isSettled` turns true a row that left the filter is already gone; the spec
  // «keeps focus in the rows when a skipped row leaves the open filter» holds that order to account.
  useEffect(() => {
    const action = pending.current

    if (!isSettled || action === undefined) return
    pending.current = undefined

    if (document.activeElement !== null && document.activeElement !== document.body) return

    if (isFocusable(action.element)) {
      action.element.focus()

      return
    }

    const row = listRef.current?.querySelector(`[data-row-number="${String(action.rowNumber)}"]`)
    const button = row?.querySelector<HTMLButtonElement>('button:not(:disabled)')

    // The list may have been swapped for the empty message by the same answer.
    ;(button ?? listRef.current ?? emptyRef.current)?.focus()
  }, [isSettled, rows])

  return { listRef, emptyRef, remember }
}

function isFocusable(element: Element | null): element is HTMLElement {
  return element instanceof HTMLElement && element.isConnected && !element.matches(':disabled')
}
