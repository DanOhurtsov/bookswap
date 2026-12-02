'use client'

import Link from 'next/link'
import type { NetworkCopy, NetworkOwner } from '@bookswap/shared'
import { COPY_STATUS_LABELS, formatDate } from '@/app/lib/labels'
import { BorrowRequestForm } from '@/features/loans/index.client'
import { useCopyRequest, type CopyRequestCallbacks } from '../model/use-copy-request'

export type { RequestOutcome } from '../model/use-copy-request'

/** What a request needs from the list around the copy. */
interface RequestProps extends CopyRequestCallbacks {
  /** The book, named in the phone's sheet: the list it was asked from is hidden under it. */
  bookTitle: string
}

interface CopyProps extends RequestProps {
  copy: NetworkCopy
  ownerName: string
  relation: NetworkOwner['relation']
}

/**
 * One visible copy: its status, the expected return date, and the request action — the same
 * «Попросити книжку» form as on a friend's shelf (`BorrowRequestForm`), under the copy or, on a phone,
 * in a sheet over the list.
 */
export function NetworkCopyActions({
  copy,
  ownerName,
  relation,
  bookTitle,
  onRequested,
  onOutcomeClosed,
}: CopyProps) {
  const { isOpen, open, close, handleSettled, canRequest, requestButton, statusLine } =
    useCopyRequest(copy, { onRequested, onOutcomeClosed })

  return (
    <li className="copy">
      <span ref={statusLine} tabIndex={-1} className="book__meta">
        {COPY_STATUS_LABELS[copy.status]}
        {copy.expectedReturnAt !== null &&
          ` · орієнтовно вільна ${formatDate(copy.expectedReturnAt)}`}
      </span>{' '}
      {/* An open form stays until it is closed: its outcome outlives the re-read list, where the copy
          it has just been asked for is no longer `canRequest`. The list carries no loan of the viewer's
          own, so a duplicate request has no link to open — `myLoanId` is unknown here, not absent. */}
      {isOpen ? (
        <BorrowRequestForm
          copyId={copy.id}
          bookTitle={bookTitle}
          ownerName={ownerName}
          myLoanId={null}
          expectedReturnAt={copy.expectedReturnAt}
          onSettled={handleSettled}
          onClose={close}
        />
      ) : canRequest ? (
        <button ref={requestButton} type="button" onClick={open}>
          Попросити
        </button>
      ) : relation === 'OTHER' ? (
        <span className="book__meta">
          <Link href="/friends">Спочатку додайте власника в друзі</Link>
        </span>
      ) : relation === 'SELF' ? (
        <span className="book__meta">Ваш примірник.</span>
      ) : (
        <span className="book__meta">Зараз попросити не можна.</span>
      )}
    </li>
  )
}

/** All of one owner's visible copies. */
export function NetworkOwnerCopies({
  owner,
  bookTitle,
  onRequested,
  onOutcomeClosed,
}: { owner: NetworkOwner } & RequestProps) {
  return (
    <ul className="copies">
      {owner.copies.map((copy) => (
        <NetworkCopyActions
          key={copy.id}
          copy={copy}
          ownerName={owner.owner.displayName}
          relation={owner.relation}
          bookTitle={bookTitle}
          onRequested={onRequested}
          onOutcomeClosed={onOutcomeClosed}
        />
      ))}
    </ul>
  )
}
