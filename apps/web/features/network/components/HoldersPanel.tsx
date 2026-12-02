'use client'

import Link from 'next/link'
import { useId } from 'react'
import type { Edition, PublicUser } from '@bookswap/shared'
import { personHref } from '@/app/lib/person-href'
import { UserAvatar } from '@/components/Friends/UserAvatar'
import { BorrowRequestForm } from '@/features/loans/index.client'
import { toHoldersView, type HolderCopyView, type HolderRowView } from '../model/holders-view'
import type { HoldersState } from '../model/use-holders'
import { useCopyRequest } from '../model/use-copy-request'

type HoldersPanelProps = {
  /** Read by the page, which also counts friends per edition and per text from the same answer. */
  holders: HoldersState
  reload: () => Promise<void>
  /** The work's editions: a friend's copy is named by its edition, «видавець, рік». */
  editions: readonly Edition[]
  workTitle: string
}

/**
 * «У друзів» on the work page (canvas «Work Page upd»): one row per friend with a visible copy — who,
 * the copy's status and edition, and «Попросити», which opens the same request form as a friend's
 * shelf (`BorrowRequestForm`), under the row or, on a phone, in a sheet.
 */
export function HoldersPanel({ holders, reload, editions, workTitle }: HoldersPanelProps) {
  const headingId = useId()
  const view = holders.status === 'ready' ? toHoldersView(holders.data.groups, editions) : undefined

  return (
    <section className="work-card work-friends" aria-labelledby={headingId}>
      <div className="work-card__head">
        <h2 id={headingId}>У друзів</h2>
        {view !== undefined && view.summary !== '' && (
          <span className="work-card__count">{view.summary}</span>
        )}
      </div>

      {holders.status === 'loading' && (
        <p className="status status--pending">Шукаю серед друзів…</p>
      )}

      {holders.status === 'error' && (
        <div role="alert" className="work-card__failure">
          <p className="status status--error">{holders.message}</p>
          <button type="button" className="work-link-button" onClick={() => void reload()}>
            Спробувати ще раз
          </button>
        </div>
      )}

      {view !== undefined && view.rows.length === 0 && (
        <div className="work-card__empty">
          <p className="work-card__empty-title">Поки немає в жодного друга</p>
          <p>Запросіть друзів — можливо, вона є в когось із них.</p>
          <Link href="/friends" className="work-link-button">
            Запросити друзів
          </Link>
        </div>
      )}

      {view !== undefined && view.rows.length > 0 && (
        <ul className="work-friends__list">
          {view.rows.map((row) => (
            <HolderRow key={row.owner.id} row={row} workTitle={workTitle} onRequested={reload} />
          ))}
        </ul>
      )}
    </section>
  )
}

type HolderRowProps = {
  row: HolderRowView
  workTitle: string
  onRequested: () => Promise<void>
}

function HolderRow({ row, workTitle, onRequested }: HolderRowProps) {
  return (
    <li className="work-friend">
      {/* Decorative: the initials repeat the name, which is the link. */}
      <span aria-hidden="true" className="work-friend__face">
        <UserAvatar user={row.owner} variant="pastel" className="work-friend__avatar" />
      </span>
      <div className="work-friend__body">
        <Link href={personHref(row.owner)} className="work-friend__name">
          {row.owner.displayName}
        </Link>
        <ul className="work-friend__copies">
          {row.copies.map((copy) => (
            <HolderCopy
              key={copy.copy.id}
              view={copy}
              owner={row.owner}
              relation={row.relation}
              workTitle={workTitle}
              onRequested={onRequested}
            />
          ))}
        </ul>
      </div>
    </li>
  )
}

type HolderCopyProps = {
  view: HolderCopyView
  owner: PublicUser
  relation: HolderRowView['relation']
  workTitle: string
  onRequested: () => Promise<void>
}

function HolderCopy({ view, owner, relation, workTitle, onRequested }: HolderCopyProps) {
  const { copy } = view
  const { isOpen, open, close, handleSettled, canRequest, hasSent, requestButton, statusLine } =
    useCopyRequest(copy, { onRequested })

  return (
    <li className="work-friend__copy">
      <span className="work-friend__facts">
        <span ref={statusLine} tabIndex={-1} className="work-friend__status" data-tone={view.tone}>
          {view.status}
        </span>
        <span className="work-friend__edition">{view.edition}</span>
      </span>

      {/* The open form stays until it is closed: its outcome outlives the re-read list. The list
          carries no loan of the viewer's own, so `myLoanId` is unknown here, not absent. */}
      {isOpen ? (
        <div className="work-friend__form">
          <BorrowRequestForm
            copyId={copy.id}
            bookTitle={workTitle}
            ownerName={owner.displayName}
            myLoanId={null}
            expectedReturnAt={copy.expectedReturnAt}
            onSettled={handleSettled}
            onClose={close}
          />
        </div>
      ) : canRequest ? (
        <button
          ref={requestButton}
          type="button"
          className="work-button work-button--secondary work-friend__action"
          aria-label={`Попросити книжку: ${owner.displayName}`}
          onClick={open}
        >
          Попросити
        </button>
      ) : hasSent ? (
        <span className="work-friend__sent work-friend__action">Запит надіслано</span>
      ) : relation === 'OTHER' ? (
        <Link href="/friends" className="work-friend__action">
          Спочатку додайте власника в друзі
        </Link>
      ) : (
        <span className="work-friend__action work-friend__unavailable">
          <button
            type="button"
            className="work-button work-button--secondary"
            aria-label={`Попросити книжку: ${owner.displayName}`}
            disabled
          >
            Попросити
          </button>
          {view.tone === 'home' && (
            <span className="work-friend__hint">Зараз попросити не можна</span>
          )}
        </span>
      )}
    </li>
  )
}
