'use client'

import { useState, type ReactNode } from 'react'
import type { OwnCopy } from '@bookswap/shared'
import { CreateGuestLoanForm, type GuestLoanBook } from '@/features/guest-loans/index.client'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { nextOwnerStatus } from '../model/copy-rules'
import { ARCHIVED_PLACE, ownCopyPlace, type ShelfPlace } from '../model/shelf-view'
import { useCopyDraft } from '../model/use-copy-draft'
import { useCopyUpdate } from '../model/use-copy-update'
import type { ShelfActions } from '../model/use-shelf-actions'
import { CopyEditForm } from './CopyEditForm'
import { ArchivedCopyMenu, CopyMenu, type CopyMenuTarget } from './CopyMenu'
import { RecordExistingLoanForm } from './RecordExistingLoanForm'
import { ShelfCopyRow } from './ShelfParts'

type CopyRowMode = 'idle' | CopyMenuTarget

/**
 * Where a copy's menu goes. `corner` — the card holds only this copy: the card is its way in, and
 * the menu sits in the card's corner. `row` — one of several: a row of its own, with its own link.
 */
export type CopyPlacement = { kind: 'corner' } | { kind: 'row'; number: number; href: string }

type CopyRowProps = {
  copy: OwnCopy
  placement: CopyPlacement
  /** The copy's book: its title names the row's menu, and the guest loan form shows it as chosen. */
  book: GuestLoanBook
  actions: ShelfActions
  onSaved: () => Promise<void>
}

/**
 * A copy on the shelf and the menu of what can be done with it. The edit form and the two handover
 * forms open in a dialog from that menu, so the card itself carries no buttons. The edit draft and
 * the pending flag live here, above the dialogs, so they do not depend on which one is open.
 */
export function CopyRow({ copy, placement, book, actions, onSaved }: CopyRowProps) {
  const { title } = book
  const [mode, setMode] = useState<CopyRowMode>('idle')
  const draft = useCopyDraft(copy)
  const update = useCopyUpdate({ copyId: copy.id, onSaved, onFailure: actions.reportFailure })

  function close(): void {
    setMode('idle')
  }

  function save(): void {
    const body = draft.submit()

    if (body === undefined) return

    void update.patch(body, close)
  }

  return (
    <RowLayout
      placement={placement}
      title={title}
      place={ownCopyPlace(copy)}
      menu={
        <CopyMenu
          copy={copy}
          label={menuLabel(title)}
          disabled={update.pending || actions.isBusy}
          onSelectTarget={setMode}
          onToggleStatus={() => {
            void update.patch({ status: nextOwnerStatus(copy.status) })
          }}
          onArchive={() => {
            actions.archive(copy)
          }}
          onDelete={() => {
            actions.askToDelete(copy)
          }}
        />
      }
    >
      <FormDialog
        title="Редагувати примірник"
        open={mode === 'edit'}
        locked={update.pending}
        onClose={close}
      >
        <CopyEditForm
          copyId={copy.id}
          draft={draft}
          pending={update.pending}
          onSave={save}
          onCancel={close}
        />
      </FormDialog>

      <FormDialog title="Записати передану книжку" open={mode === 'record'} onClose={close}>
        <RecordExistingLoanForm
          copyId={copy.id}
          onRecorded={async () => {
            close()
            await onSaved()
          }}
          onCancel={close}
        />
      </FormDialog>

      <FormDialog
        title="Позичити гостю"
        open={mode === 'recordGuest'}
        className="guest-loan-dialog"
        onClose={close}
      >
        <CreateGuestLoanForm
          copyId={copy.id}
          book={book}
          onCreated={async () => {
            close()
            await onSaved()
          }}
          onCancel={close}
        />
      </FormDialog>
    </RowLayout>
  )
}

type ArchivedCopyRowProps = {
  copy: OwnCopy
  placement: CopyPlacement
  title: string
  actions: ShelfActions
}

export function ArchivedCopyRow({ copy, placement, title, actions }: ArchivedCopyRowProps) {
  return (
    <RowLayout
      placement={placement}
      title={title}
      place={ARCHIVED_PLACE}
      menu={
        <ArchivedCopyMenu
          copyId={copy.id}
          label={menuLabel(title)}
          disabled={actions.isBusy}
          onRestore={() => {
            actions.restore(copy)
          }}
        />
      }
    />
  )
}

const menuLabel = (title: string): string => `Дії з примірником «${title}»`

type RowLayoutProps = {
  placement: CopyPlacement
  title: string
  place: ShelfPlace
  menu: ReactNode
  /** The dialogs the menu opens; they render in a portal, so where they sit here does not show. */
  children?: ReactNode
}

/** In the corner, the menu alone: the card already says the copy's place. In a row, all three. */
function RowLayout({ placement, title, place, menu, children }: RowLayoutProps) {
  if (placement.kind === 'corner') {
    return (
      <>
        {menu}
        {children}
      </>
    )
  }

  return (
    <ShelfCopyRow
      number={placement.number}
      title={title}
      href={placement.href}
      place={place}
      menu={menu}
    >
      {children}
    </ShelfCopyRow>
  )
}

type FormDialogProps = {
  title: string
  open: boolean
  /** The form has a request in flight: the dialog stays until it is over. */
  locked?: boolean
  /** A form's own look for its dialog, on top of the shared one. */
  className?: string
  onClose: () => void
  children: ReactNode
}

function FormDialog({
  title,
  open,
  locked = false,
  className,
  onClose,
  children,
}: FormDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !locked) onClose()
      }}
    >
      <DialogContent showCloseButton={false} className={cn('sm:max-w-md', className)}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}
