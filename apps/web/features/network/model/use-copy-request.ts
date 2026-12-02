'use client'

import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { NetworkCopy } from '@bookswap/shared'
import type { ClosedBorrowPhase } from '@/features/loans/index.client'

/** How a request was settled: sent, or refused by one of the 409s. */
export type RequestOutcome = ClosedBorrowPhase['kind']

export interface CopyRequestCallbacks {
  /** Reads the surrounding data again once a request is settled, told how it was. */
  onRequested: (outcome: RequestOutcome) => void | Promise<void>
  /**
   * The outcome of a settled request was closed — by «Закрити», or in the phone's sheet by Escape or
   * its ✕. For a list that reads itself again only then; «Скасувати» on a draft is not an outcome.
   */
  onOutcomeClosed?: ((outcome: RequestOutcome) => void) | undefined
}

/**
 * The «Попросити» flow of one visible copy, whatever line draws it (`NetworkCopyActions` in the
 * catalog, the friend's row on the work page): the open form, how it was settled, and where the focus
 * goes when it closes.
 */
export function useCopyRequest(
  copy: NetworkCopy,
  { onRequested, onOutcomeClosed }: CopyRequestCallbacks,
) {
  const [isOpen, setOpen] = useState(false)
  const [settled, setSettled] = useState<RequestOutcome>()
  // The server has just said this copy cannot be asked for: newer than the list it was asked from, so
  // «Попросити» does not come back over that list. The list read again decides from then on.
  const [refusedOver, setRefusedOver] = useState<NetworkCopy>()
  // A request this line sent: the list read again says only «cannot be asked for», not why.
  const [hasSent, setSent] = useState(false)
  const canRequest = copy.canRequest && refusedOver !== copy
  const requestButton = useRef<HTMLButtonElement>(null)
  const statusLine = useRef<HTMLSpanElement>(null)

  // The form takes the focus with it: back to «Попросити», or — once the re-read copy can no longer be
  // asked for — to the copy's own line, never to the top of the page.
  const close = () => {
    flushSync(() => {
      setOpen(false)
      setSettled(undefined)
    })
    ;(requestButton.current ?? statusLine.current)?.focus()
    if (settled !== undefined) onOutcomeClosed?.(settled)
  }

  const handleSettled = (outcome: ClosedBorrowPhase) => {
    setSettled(outcome.kind)
    if (outcome.kind === 'unavailable') setRefusedOver(copy)
    if (outcome.kind === 'sent') setSent(true)

    return onRequested(outcome.kind)
  }

  return {
    isOpen,
    open: () => {
      setOpen(true)
    },
    close,
    handleSettled,
    canRequest,
    hasSent,
    requestButton,
    statusLine,
  }
}
