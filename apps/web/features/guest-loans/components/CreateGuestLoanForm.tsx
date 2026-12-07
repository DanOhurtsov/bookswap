'use client'

import Link from 'next/link'
import { useState } from 'react'
import { FormStatus } from '@/components/Form/FormStatus'
import { useContacts } from '@/features/contacts/index.client'
import type { GuestLoanBook } from './GuestLoanBookCard'
import { GuestLoanDraftForm } from './GuestLoanDraftForm'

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
   * guest's link. `onCreated` waits for «Закрити»; this one lets a container reread the copy at once.
   */
  onConfirmationRequested?: () => void
}

/**
 * Stage 10 (10f.3, 10i.3): власник записує книжку, віддану людині без акаунта BookSwap.
 *
 * Дзеркалить `RecordExistingLoanForm` (10e), лише замість друга — приватний контакт
 * (`ExternalBorrower`). Picks what to show: the contacts as they load, the fields, or — once a
 * confirmation request exists — the way to the guest's link. The request's id lives here, so it
 * outlives the fields it came from.
 */
export function CreateGuestLoanForm({
  copyId,
  book,
  onCreated,
  onCancel,
  onPendingChange,
  onConfirmationRequested,
}: CreateGuestLoanFormProps) {
  const { state } = useContacts()
  /** Створений запит підтвердження: форма лишається, щоб вести власника до видачі посилання. */
  const [requestedId, setRequestedId] = useState<string>()

  if (state.status === 'loading')
    return <p className="status status--pending">Завантажую контакти…</p>

  if (state.status === 'error') {
    return (
      <>
        <FormStatus error={new Error(state.message)} />
        <CancelButton onCancel={onCancel} />
      </>
    )
  }

  if (state.contacts.length === 0) {
    return (
      <>
        <p className="empty">
          Позичити гостю можна лише за наявним контактом. Спершу{' '}
          <Link href="/contacts">додайте контакт</Link>.
        </p>
        <CancelButton onCancel={onCancel} />
      </>
    )
  }

  if (requestedId !== undefined) {
    return (
      <div className="form">
        <div className="alert alert--ok" role="status">
          <p>
            Запит підтвердження створено. Отримання гостем <strong>ще не підтверджене</strong>, а
            примірник недоступний для нових позик. Далі видайте гостю посилання.
          </p>
        </div>
        <div className="person__actions">
          <Link href={`/loans/guest?confirmationId=${encodeURIComponent(requestedId)}`}>
            Видати посилання гостю
          </Link>
          <button
            type="button"
            className="button--ghost"
            onClick={() => {
              void onCreated()
            }}
          >
            Закрити
          </button>
        </div>
      </div>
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
      onRequested={(confirmationId) => {
        setRequestedId(confirmationId)
        onConfirmationRequested?.()
      }}
    />
  )
}

function CancelButton({ onCancel }: { onCancel: () => void }) {
  return (
    <button type="button" className="button--ghost" onClick={onCancel}>
      Скасувати
    </button>
  )
}
