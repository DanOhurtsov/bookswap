'use client'

import Link from 'next/link'
import { useEffect, useRef, type ReactNode } from 'react'
import type { FriendRequest } from '@bookswap/shared'
import { CheckIcon, LoaderCircleIcon } from 'lucide-react'
import { personHref } from '@/app/lib/person-href'
import { UserAvatar } from '@/components/Friends/UserAvatar'
import { sentDate, type IncomingRow } from '@/components/Friends/friends-view'

type RequestRowFrameProps = {
  request: FriendRequest
  meta: ReactNode
  /** «Ви надіслали» keeps its one control beside the name on a phone too. */
  outgoing?: boolean
  children: ReactNode
}

/** Avatar, «Ім’я @нік» and one line about the request; the row's controls go on the right. */
function RequestRowFrame({ request, meta, outgoing = false, children }: RequestRowFrameProps) {
  return (
    <li className={outgoing ? 'request-row request-row--outgoing' : 'request-row'}>
      <UserAvatar user={request.user} variant="pastel" className="request-row__avatar" />
      <div className="request-row__who">
        <p className="request-row__name">
          {request.user.displayName}{' '}
          <span className="request-row__handle">@{request.user.handle}</span>
        </p>
        <p className="request-row__meta">{meta}</p>
      </div>
      <div className="request-row__actions">{children}</div>
    </li>
  )
}

function Spinner() {
  return <LoaderCircleIcon className="animate-spin" aria-hidden="true" />
}

type IncomingRequestRowProps = {
  row: IncomingRow
  busyKey: string | undefined
  onAccept: () => void
  onDecline: () => void
}

/** «Хочуть додати вас»: «Відхилити» and «Прийняти», then the outcome in the same place. */
function IncomingRequestRow({ row, busyKey, onAccept, onDecline }: IncomingRequestRowProps) {
  const { request } = row
  const name = request.user.displayName
  // The canvas rule: dates in digits («20.10.26»).
  const meta = `Хоче додати вас у друзі · ${sentDate(request.createdAt)}`

  if (row.kind === 'answered') {
    return (
      <RequestRowFrame request={request} meta={meta}>
        <RequestOutcome request={request} accepted={row.outcome === 'accepted'} />
      </RequestRowFrame>
    )
  }

  const busy = busyKey !== undefined
  const accepting = busyKey === `accept:${request.id}`
  const declining = busyKey === `decline:${request.id}`

  return (
    <RequestRowFrame request={request} meta={meta}>
      <button
        type="button"
        className="friends-button friends-button--secondary"
        disabled={busy}
        aria-busy={declining || undefined}
        aria-label={`Відхилити запит від ${name}`}
        onClick={onDecline}
      >
        {declining && <Spinner />}
        Відхилити
      </button>
      <button
        type="button"
        className="friends-button friends-button--primary"
        disabled={busy}
        aria-busy={accepting || undefined}
        aria-label={`Прийняти запит від ${name}`}
        onClick={onAccept}
      >
        {accepting && <Spinner />}
        Прийняти
      </button>
    </RequestRowFrame>
  )
}

/**
 * The answer in place of the buttons. The button that was pressed is gone, so the focus would fall
 * to the page; the outcome takes it — but only then, not when the tab is opened again later.
 */
function RequestOutcome({ request, accepted }: { request: FriendRequest; accepted: boolean }) {
  const ref = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (document.activeElement === null || document.activeElement === document.body) {
      ref.current?.focus()
    }
  }, [])

  return (
    <>
      <p
        ref={ref}
        tabIndex={-1}
        role="status"
        className={
          accepted ? 'request-row__outcome request-row__outcome--ok' : 'request-row__outcome'
        }
      >
        {accepted && <CheckIcon aria-hidden="true" />}
        {accepted ? 'Тепер ви друзі' : 'Запит відхилено'}
      </p>
      {accepted && (
        <Link
          href={personHref(request.user)}
          className="friends-button friends-button--secondary"
          aria-label={`Бібліотека: ${request.user.displayName}`}
        >
          Бібліотека
        </Link>
      )}
    </>
  )
}

type OutgoingRequestRowProps = {
  request: FriendRequest
  busyKey: string | undefined
  onCancel: () => void
}

/**
 * «Ви надіслали»: the request waits; «Скасувати запит» asks first (`confirmCancelRequest`). A phone
 * draws the canvas's short row — «Надіслано 20.10.26» and «Скасувати» beside the name — so the
 * rest of both is marked to drop there; the button's name stays whole.
 */
function OutgoingRequestRow({ request, busyKey, onCancel }: OutgoingRequestRowProps) {
  const cancelling = busyKey === `remove:${request.user.id}`

  return (
    <RequestRowFrame
      request={request}
      outgoing
      meta={
        <>
          Надіслано {sentDate(request.createdAt)}
          <span className="request-row__wide-only"> · чекає відповіді</span>
        </>
      }
    >
      <button
        type="button"
        className="friends-button friends-button--secondary request-row__cancel"
        disabled={busyKey !== undefined}
        aria-busy={cancelling || undefined}
        aria-label={`Скасувати запит до ${request.user.displayName}`}
        onClick={onCancel}
      >
        {cancelling && <Spinner />}
        {/* One inline label: as flex items of the button, the two words would get its gap. */}
        <span>
          Скасувати<span className="request-row__wide-only"> запит</span>
        </span>
      </button>
    </RequestRowFrame>
  )
}

export { IncomingRequestRow, OutgoingRequestRow }
