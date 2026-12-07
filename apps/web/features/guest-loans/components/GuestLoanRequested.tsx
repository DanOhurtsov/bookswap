'use client'

import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { CircleCheckIcon } from 'lucide-react'
import { requestedGuestLoanLine, type RequestedGuestLoan } from '../model/guest-loan-form'

type GuestLoanRequestedProps = {
  /** The book's title, for the line of what was recorded. */
  title: string
  requested: RequestedGuestLoan
  onClose: () => void
}

/**
 * Canvas «Позику створено», for the confirmation request: what was recorded, that the guest has not
 * confirmed it yet, and the way to the guest's link — issued on `/loans/guest`, not here.
 *
 * The button that sent the request is gone with the fields, so the heading takes the focus: the
 * keyboard stays in the dialog and a screen reader starts from what happened. «Закрити форму», not
 * «Закрити»: the copy page's dialog has a «×» of that name.
 */
export function GuestLoanRequested({ title, requested, onClose }: GuestLoanRequestedProps) {
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    heading.current?.focus()
  }, [])

  return (
    <div className="guest-loan-form">
      {/* The news alone is the live region; the link and the button after it are not news. */}
      <div className="guest-loan-requested" role="status">
        <span className="guest-loan-requested__icon" aria-hidden="true">
          <CircleCheckIcon />
        </span>
        <h3 className="guest-loan-requested__title" ref={heading} tabIndex={-1}>
          Запит підтвердження створено
        </h3>
        <span className="guest-loan-requested__badge">Чекає підтвердження</span>
        <p className="guest-loan-requested__line">{requestedGuestLoanLine(title, requested)}</p>
        <p className="guest-loan-requested__text">
          Отримання гостем <strong>ще не підтверджене</strong>, а примірник недоступний для нових
          позик. Далі видайте гостю посилання.
        </p>
      </div>
      <div className="guest-loan-form__actions">
        <Link
          className="guest-loan-button guest-loan-button--primary"
          href={`/loans/guest?confirmationId=${encodeURIComponent(requested.confirmationId)}`}
        >
          Видати посилання гостю
        </Link>
        <button type="button" data-ui="button" className="guest-loan-button" onClick={onClose}>
          Закрити форму
        </button>
      </div>
    </div>
  )
}
