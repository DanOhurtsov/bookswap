'use client'

import type { ReactNode } from 'react'
import { XIcon } from 'lucide-react'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog'

type OwnBookDialogProps = {
  title: string
  open: boolean
  /** A request is in flight: the dialog stays until it is over. */
  locked?: boolean
  onClose: () => void
  children: ReactNode
}

/**
 * The canvas form dialog of the copy's page (520 px, a sheet from the bottom on a phone): the edit
 * form and the two handover forms. Esc, the backdrop and «×» close it, unless it is `locked`.
 */
export function OwnBookDialog({
  title,
  open,
  locked = false,
  onClose,
  children,
}: OwnBookDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !locked) onClose()
      }}
    >
      <DialogContent showCloseButton={false} className="own-book-dialog">
        <div className="own-book-dialog__head">
          <DialogTitle className="own-book-dialog__title">{title}</DialogTitle>
          <DialogClose
            render={
              <button
                type="button"
                data-ui="button"
                className="own-book-icon-button"
                aria-label="Закрити"
                disabled={locked}
              />
            }
          >
            <XIcon aria-hidden="true" />
          </DialogClose>
        </div>
        {children}
      </DialogContent>
    </Dialog>
  )
}
