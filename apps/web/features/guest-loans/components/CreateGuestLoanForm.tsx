'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { LoaderCircleIcon, UsersRoundIcon } from 'lucide-react'
import { FormStatus } from '@/components/Form/FormStatus'
import { useContacts } from '@/features/contacts/index.client'
import type { RequestedGuestLoan } from '../model/guest-loan-form'
import type { GuestLoanBook } from './GuestLoanBookCard'
import { GuestLoanDraftForm } from './GuestLoanDraftForm'
import { GuestLoanRequested } from './GuestLoanRequested'

interface CreateGuestLoanFormProps {
  copyId: string
  /** The copy's book, shown as already chosen. */
  book: GuestLoanBook
  /** Позику створено: батько перечитує полицю/список. */
  onCreated: () => Promise<void>
  onCancel: () => void
  /** Whether a POST is in flight, for a container that must not close meanwhile (the copy's page). */
  onPendingChange?: (pending: boolean) => void
  /**
   * The confirmation request exists: the copy is already out, though the form stays open to lead to the
   * guest's link. `onCreated` waits for «Закрити форму»; this one tells the container at once.
   */
  onConfirmationRequested?: () => void
}

/**
 * Stage 10 (10f.3, 10i.3): власник записує книжку, віддану людині без акаунта BookSwap.
 *
 * Дзеркалить `RecordExistingLoanForm` (10e), лише замість друга — приватний контакт
 * (`ExternalBorrower`). Picks what to show: the contacts as they load, the fields, or — once a
 * confirmation request exists — the way to the guest's link. The request lives here, so it outlives
 * the fields it came from.
 */
export function CreateGuestLoanForm({
  copyId,
  book,
  onCreated,
  onCancel,
  onPendingChange,
  onConfirmationRequested,
}: CreateGuestLoanFormProps) {
  const { state, reload } = useContacts()
  /** Створений запит підтвердження: форма лишається, щоб вести власника до видачі посилання. */
  const [requested, setRequested] = useState<RequestedGuestLoan>()

  if (state.status === 'loading') {
    return (
      <div className="guest-loan-form">
        <p className="guest-loan-form__loading" role="status">
          <LoaderCircleIcon aria-hidden="true" className="motion-safe:animate-spin" />
          Завантажую контакти…
        </p>
      </div>
    )
  }

  if (state.status === 'error') {
    return (
      <div className="guest-loan-form">
        <FormStatus error={new Error(state.message)} />
        <FormActions onCancel={onCancel}>
          <button
            type="button"
            data-ui="button"
            className="guest-loan-button guest-loan-button--primary"
            onClick={reload}
          >
            Спробувати ще раз
          </button>
        </FormActions>
      </div>
    )
  }

  if (state.contacts.length === 0) {
    return (
      <div className="guest-loan-form">
        <div className="guest-loan-form__empty">
          <span className="guest-loan-form__empty-icon" aria-hidden="true">
            <UsersRoundIcon />
          </span>
          <p>
            Позичити гостю можна лише за наявним контактом. Спершу{' '}
            <Link href="/contacts">додайте контакт</Link>.
          </p>
        </div>
        <FormActions onCancel={onCancel} />
      </div>
    )
  }

  if (requested !== undefined) {
    return (
      <GuestLoanRequested
        title={book.title}
        requested={requested}
        onClose={() => {
          void onCreated()
        }}
      />
    )
  }

  return (
    <GuestLoanDraftForm
      copyId={copyId}
      book={book}
      contacts={state.contacts}
      onCreated={onCreated}
      onCancel={onCancel}
      {...(onPendingChange === undefined ? {} : { onPendingChange })}
      onRequested={(next) => {
        setRequested(next)
        onConfirmationRequested?.()
      }}
    />
  )
}

/** The way out of a state without fields, after its own action if it has one. */
function FormActions({ onCancel, children }: { onCancel: () => void; children?: ReactNode }) {
  return (
    <div className="guest-loan-form__actions">
      {children}
      <button type="button" data-ui="button" className="guest-loan-button" onClick={onCancel}>
        Скасувати
      </button>
    </div>
  )
}
