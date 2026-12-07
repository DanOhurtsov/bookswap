'use client'

import { useState, type ReactNode } from 'react'
import { CircleAlertIcon, LoaderCircleIcon, TriangleAlertIcon } from 'lucide-react'
import { createGuestLoanRequestSchema, type ExternalBorrower } from '@bookswap/shared'
import { ComboboxField } from '@/components/Form/ComboboxField'
import { TextField } from '@/components/Form/FormFields'
import { FormStatus } from '@/components/Form/FormStatus'
import { ApiRequestError, describeError } from '@/app/lib/api'
import { validate } from '@/app/lib/validation'
import { cn } from '@/lib/utils'
import { createGuestConfirmation } from '../api/guest-confirmation-requests'
import { createGuestLoan } from '../api/guest-loans-requests'
import {
  guestLoanErrorSummary,
  guestLoanFieldErrors,
  type GuestLoanFieldErrors,
  type RequestedGuestLoan,
} from '../model/guest-loan-form'
import { GuestLoanBookCard, type GuestLoanBook } from './GuestLoanBookCard'

type GuestLoanDraftFormProps = {
  copyId: string
  book: GuestLoanBook
  contacts: readonly ExternalBorrower[]
  /** Позику записано зі слів власника: батько перечитує полицю/сторінку й закриває форму. */
  onCreated: () => Promise<void>
  onCancel: () => void
  onPendingChange?: (pending: boolean) => void
  /** The confirmation request exists: the parent keeps it and shows the way to the guest's link. */
  onRequested: (requested: RequestedGuestLoan) => void
}

/** The two ways to save: at the owner's word (10f.3), or asking the guest to confirm (10i.3). */
type SaveMode = 'manual' | 'confirmation'

/** Сьогоднішня дата UTC — та сама, що рахує сервер, тож `max` не розходиться з перевіркою. */
const todayUtc = (): string => new Date().toISOString().slice(0, 10)

/**
 * The guest loan's fields (canvas «Гостьова позика», fitted to the copy's dialog): the copy's book,
 * one of the owner's contacts and the real handover date, the return date optional. Two ways to
 * save: at the owner's word (10f.3) or asking the guest to confirm (10i.3).
 *
 * D2 лишається відкритим release blocker — банер про синтетичні дані показується тут, а не лише на
 * сторінці контактів, бо саме тут вводиться дата фактичної передачі разом із чужим (навіть якщо
 * приватним) псевдонімом.
 */
export function GuestLoanDraftForm({
  copyId,
  book,
  contacts,
  onCreated,
  onCancel,
  onPendingChange,
  onRequested,
}: GuestLoanDraftFormProps) {
  const [externalBorrowerId, setExternalBorrowerId] = useState('')
  const [handedAt, setHandedAt] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [errors, setErrors] = useState<GuestLoanFieldErrors>({})
  const [failure, setFailure] = useState<unknown>()
  /** Which of the two saves is in flight: that button shows it, and every button waits. */
  const [pending, setPending] = useState<SaveMode>()
  const summary = guestLoanErrorSummary(errors)

  function changePending(next: SaveMode | undefined): void {
    setPending(next)
    onPendingChange?.(next !== undefined)
  }

  async function submit(mode: SaveMode): Promise<void> {
    const result = validate(createGuestLoanRequestSchema, {
      copyId,
      externalBorrowerId,
      handedAt,
      ...(dueAt === '' ? {} : { dueAt }),
    })

    if (!result.ok) {
      setErrors(guestLoanFieldErrors(result.errors))
      return
    }

    setErrors({})
    setFailure(undefined)
    changePending(mode)

    try {
      if (mode === 'manual') {
        await createGuestLoan(result.data)
        await onCreated()
      } else {
        const created = await createGuestConfirmation(result.data)

        changePending(undefined)
        onRequested({
          confirmationId: created.confirmation.id,
          contactAlias: contacts.find((contact) => contact.id === externalBorrowerId)?.alias ?? '',
          handedAt: result.data.handedAt,
          ...(result.data.dueAt === undefined ? {} : { dueAt: result.data.dueAt }),
        })
      }
    } catch (error) {
      setFailure(error instanceof ApiRequestError ? error : new Error(describeError(error)))
      changePending(undefined)
    }
  }

  return (
    <div className="guest-loan-form">
      <div className="guest-loan-form__synthetic" role="note">
        <TriangleAlertIcon aria-hidden="true" />
        <p>
          <strong>Лише синтетичні тестові дані.</strong> Не вводьте справжні імена чи контакти
          людей.
        </p>
      </div>

      <p className="guest-loan-form__lead">
        Це позика людині без акаунта BookSwap. Можна записати її одразу — тоді вона позначиться як
        передана <strong>зі слів власника</strong> (гість її не підтверджує). Або записати й
        попросити гостя підтвердити отримання за посиланням: до його відповіді книжка недоступна для
        нових позик, а отримання не вважається підтвердженим. Друзям і стороннім цей факт завжди
        видно анонімно.
      </p>

      <GuestLoanBookCard id={`guest-book-${copyId}`} book={book} />

      {/* By id: two contacts may share an alias. */}
      <ComboboxField
        id={`guest-contact-${copyId}`}
        label="Кому віддали"
        value={externalBorrowerId}
        error={errors.externalBorrowerId}
        placeholder="— оберіть контакт —"
        options={contacts.map((contact) => ({ value: contact.id, label: contact.alias }))}
        onValueChange={setExternalBorrowerId}
      />

      <div className="guest-loan-form__dates">
        <TextField
          id={`guest-handed-${copyId}`}
          label="Коли віддали"
          type="date"
          max={todayUtc()}
          hint="Фактична дата передачі, не в майбутньому."
          value={handedAt}
          error={errors.handedAt}
          onChange={(event) => {
            setHandedAt(event.target.value)
          }}
        />

        <TextField
          id={`guest-due-${copyId}`}
          label="Повернути до"
          type="date"
          min={handedAt === '' ? undefined : handedAt}
          hint="Необов’язково. Не раніше дати передачі."
          value={dueAt}
          error={errors.dueAt}
          onChange={(event) => {
            setDueAt(event.target.value)
          }}
        />
      </div>

      {/* Under the fields, next to the buttons: where the eyes are after a press, even in a long sheet. */}
      {summary !== undefined && (
        <p className="guest-loan-form__summary" role="alert">
          <CircleAlertIcon aria-hidden="true" />
          {summary}
        </p>
      )}

      <FormStatus error={failure} />

      {/* The guest's confirmation leads, as in the canvas; the owner's word alone is the fallback. */}
      <div className="guest-loan-form__actions">
        <SaveButton
          mode="confirmation"
          pending={pending}
          primary
          onSave={(mode) => void submit(mode)}
        >
          Записати й попросити підтвердження гостя
        </SaveButton>
        <SaveButton mode="manual" pending={pending} onSave={(mode) => void submit(mode)}>
          {pending === 'manual' ? 'Записую…' : 'Записати гостьову позику'}
        </SaveButton>
        <button
          type="button"
          data-ui="button"
          className="guest-loan-button"
          disabled={pending !== undefined}
          onClick={onCancel}
        >
          Скасувати
        </button>
      </div>
    </div>
  )
}

type SaveButtonProps = {
  mode: SaveMode
  pending: SaveMode | undefined
  primary?: boolean
  onSave: (mode: SaveMode) => void
  children: ReactNode
}

/** One of the two saves: disabled while either runs, the spinner on the one that does (canvas `.is-loading`). */
function SaveButton({ mode, pending, primary = false, onSave, children }: SaveButtonProps) {
  const busy = pending === mode

  return (
    <button
      type="button"
      data-ui="button"
      className={cn('guest-loan-button', primary && 'guest-loan-button--primary')}
      disabled={pending !== undefined}
      aria-busy={busy}
      onClick={() => {
        onSave(mode)
      }}
    >
      {busy && <LoaderCircleIcon aria-hidden="true" className="motion-safe:animate-spin" />}
      {children}
    </button>
  )
}
