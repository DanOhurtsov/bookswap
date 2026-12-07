'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowUpRightIcon, BellIcon, CalendarIcon, CircleAlertIcon, HouseIcon } from 'lucide-react'
import { useToastManager } from '@/components/ui/toast'
import { CreateGuestLoanForm, type GuestLoanBook } from '@/features/guest-loans/index.client'
import { RecordExistingLoanForm } from '@/features/library/own-library/index.client'
import type { CopyPanel, PanelAction, PanelTone } from '../model/copy-panel'
import { OwnBookDialog } from './OwnBookDialog'

const TONE_ICON: Readonly<Record<PanelTone, typeof HouseIcon>> = {
  hold: HouseIcon,
  wait: BellIcon,
  agreed: CalendarIcon,
  over: CircleAlertIcon,
  done: HouseIcon,
}

type Handover = 'record' | 'guest'

const HANDOVER_TITLE: Readonly<Record<Handover, string>> = {
  record: 'Записати передачу',
  guest: 'Позичити гостю',
}

type CopyPanelCardProps = {
  copyId: string
  /** The copy's book, for the guest loan form to show as chosen. */
  book: GuestLoanBook
  panel: CopyPanel
  /** A loan was recorded or a guest's confirmation requested: the copy and its history are read again. */
  onHandedOver: () => Promise<void>
}

/**
 * Canvas «Блок статусу з діями»: the copy's state now and its one next step. The two handover forms
 * are the shelf's own (`RecordExistingLoanForm`, `CreateGuestLoanForm`), opened in a dialog here.
 *
 * While a form's request is in flight the dialog cannot be closed by any means (Esc, «×», the
 * backdrop), so an answer never lands in a closed form and is never missed by the page.
 */
export function CopyPanelCard({ copyId, book, panel, onHandedOver }: CopyPanelCardProps) {
  const [handover, setHandover] = useState<Handover>()
  const [pending, setPending] = useState(false)
  /** The guest's confirmation was requested in this opening, and the page has already reread the copy. */
  const [requested, setRequested] = useState(false)
  const toasts = useToastManager()
  const Icon = TONE_ICON[panel.tone]

  function open(next: Handover): void {
    setPending(false)
    setRequested(false)
    setHandover(next)
  }

  function close(): void {
    setPending(false)
    setHandover(undefined)
  }

  async function handedOver(): Promise<void> {
    close()
    toasts.add({ title: 'Передачу записано' })
    await onHandedOver()
  }

  /**
   * The copy is out the moment the request exists, whatever closes the dialog after it (Esc, «×»,
   * the backdrop or the form's «Закрити»): the page rereads it now, and the form stays for the link.
   */
  function confirmationRequested(): void {
    setRequested(true)
    void onHandedOver()
  }

  // After a confirmation request the form's «Закрити» comes here as `onCreated`: the page is fresh.
  async function guestCreated(): Promise<void> {
    if (!requested) {
      await handedOver()
      return
    }

    close()
  }

  return (
    <section className="own-book-panel" data-tone={panel.tone} aria-labelledby="own-book-panel">
      <div className="own-book-panel__head">
        <span className="own-book-panel__icon" aria-hidden="true">
          <Icon />
        </span>
        <div className="own-book-panel__text" aria-live="polite">
          <h2 id="own-book-panel">{panel.title}</h2>
          {panel.text !== null && <p>{panel.text}</p>}
        </div>
      </div>

      {panel.actions.length > 0 && (
        <div className="own-book-panel__actions">
          {panel.actions.map((action) => (
            <PanelButton key={action.label} action={action} onHandover={open} />
          ))}
        </div>
      )}

      <OwnBookDialog
        title={HANDOVER_TITLE[handover ?? 'record']}
        open={handover !== undefined}
        locked={pending}
        onClose={close}
      >
        {handover === 'record' && (
          <RecordExistingLoanForm
            copyId={copyId}
            onRecorded={handedOver}
            onCancel={close}
            onPendingChange={setPending}
          />
        )}
        {handover === 'guest' && (
          <CreateGuestLoanForm
            copyId={copyId}
            book={book}
            onCreated={guestCreated}
            onCancel={close}
            onPendingChange={setPending}
            onConfirmationRequested={confirmationRequested}
          />
        )}
      </OwnBookDialog>
    </section>
  )
}

function PanelButton({
  action,
  onHandover,
}: {
  action: PanelAction
  onHandover: (handover: Handover) => void
}) {
  const className = action.primary ? 'own-book-button own-book-button--primary' : 'own-book-button'

  if (action.kind === 'link') {
    return (
      <Link className={className} href={action.href}>
        {action.label}
        {!action.primary && <ArrowUpRightIcon aria-hidden="true" />}
      </Link>
    )
  }

  return (
    <button
      type="button"
      data-ui="button"
      className={className}
      onClick={() => {
        onHandover(action.kind)
      }}
    >
      {action.label}
    </button>
  )
}
