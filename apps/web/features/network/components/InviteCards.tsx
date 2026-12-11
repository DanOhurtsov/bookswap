'use client'

import {
  CheckIcon,
  CircleAlertIcon,
  CircleXIcon,
  LinkIcon,
  LoaderCircleIcon,
  MailIcon,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useId, type ReactNode, type Ref } from 'react'
import type { PublicUser } from '@bookswap/shared'
import { UserAvatar } from '@/components/Friends/UserAvatar'
import { cn } from '@/lib/utils'
import type { InviteBadge, InviteLink, InviteNotice, InviteResult } from '../model/invite-view'

const BADGE_CLASS = {
  accent: 'invite-badge--accent',
  neutral: 'invite-badge--neutral',
} as const satisfies Record<InviteBadge['tone'], string>

const LINK_CLASS = {
  primary: 'invite-button--primary',
  secondary: 'invite-button--secondary',
} as const satisfies Record<InviteLink['tone'], string>

const NOTICE_ICON = {
  declined: CircleXIcon,
  alert: CircleAlertIcon,
  link: LinkIcon,
  mail: MailIcon,
} as const satisfies Record<InviteNotice['icon'], LucideIcon>

const NOTICE_TONE_CLASS = {
  neutral: 'invite-notice__icon--neutral',
  danger: 'invite-notice__icon--danger',
  accent: 'invite-notice__icon--accent',
} as const satisfies Record<InviteNotice['tone'], string>

/** Canvas «02 · checking»: the card's skeleton, and one line that says what is going on. */
export function InviteSkeleton() {
  return (
    <section className="invite-card" aria-busy="true">
      <div className="invite-who" aria-hidden="true">
        <span className="shelf-skeleton invite-skeleton__avatar" />
        <span className="invite-skeleton__lines">
          <span className="shelf-skeleton invite-skeleton__name" />
          <span className="shelf-skeleton invite-skeleton__handle" />
        </span>
      </div>
      <p className="invite-checking" role="status">
        <LoaderCircleIcon className="motion-safe:animate-spin" aria-hidden="true" />
        Перевіряємо запрошення…
      </p>
    </section>
  )
}

type InviteWhoProps = {
  inviter: PublicUser
  badge: InviteBadge | null
}

/** The avatar is a picture of the name beside it: read once, by the name. */
function InviteWho({ inviter, badge }: InviteWhoProps) {
  return (
    <div className="invite-who">
      <span className="invite-who__avatar" aria-hidden="true">
        <UserAvatar user={inviter} variant="pastel" />
      </span>
      <span className="invite-who__text">
        <span className="invite-who__name">{inviter.displayName}</span>
        <span className="invite-who__handle">@{inviter.handle}</span>
      </span>
      {badge !== null && (
        <span className={cn('invite-badge', BADGE_CLASS[badge.tone])}>{badge.label}</span>
      )}
    </div>
  )
}

type InviteActionsProps = {
  links: readonly InviteLink[]
  /** A button before the links, as the canvas puts «Спробувати ще раз». */
  children?: ReactNode
}

function InviteActions({ links, children }: InviteActionsProps) {
  return (
    <div className="invite-actions">
      {children}
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          replace={link.replace === true}
          className={cn('invite-button', LINK_CLASS[link.tone])}
        >
          {link.label}
        </Link>
      ))}
    </div>
  )
}

type InviteOfferProps = {
  inviter: PublicUser
  /** The answer to «Прийняти дружбу» is on its way: both buttons wait for it. */
  isAccepting: boolean
  onAccept: () => void
  onDecline: () => void
  headingRef: Ref<HTMLHeadingElement>
}

/** Canvas «01 · active» and «03 · accepting»: who invites, what it gives, and the explicit consent. */
export function InviteOffer({
  inviter,
  isAccepting,
  onAccept,
  onDecline,
  headingRef,
}: InviteOfferProps) {
  const titleId = useId()

  return (
    <section className="invite-card" aria-labelledby={titleId}>
      <InviteWho inviter={inviter} badge={null} />
      <div className="invite-card__heading">
        <h2 id={titleId} ref={headingRef} tabIndex={-1} className="invite-card__title">
          Запрошує вас у друзі
        </h2>
        <p className="invite-card__text">
          {inviter.displayName} запрошує вас до BookSwap. Прийміть запрошення, щоб стати друзями.
        </p>
      </div>
      <ul className="invite-points">
        <li>
          <CheckIcon aria-hidden="true" />
          Ви бачитимете бібліотеки одне одного й зможете просити книжки.
        </li>
        <li>
          <CheckIcon aria-hidden="true" />
          Без вашого підтвердження дружба не з’явиться.
        </li>
      </ul>
      <div className="invite-actions">
        <button
          type="button"
          data-ui="button"
          className="invite-button invite-button--primary"
          aria-busy={isAccepting || undefined}
          disabled={isAccepting}
          onClick={onAccept}
        >
          {isAccepting && (
            <LoaderCircleIcon className="motion-safe:animate-spin" aria-hidden="true" />
          )}
          {isAccepting ? 'Приймаємо…' : 'Прийняти дружбу'}
        </button>
        <button
          type="button"
          data-ui="button"
          className="invite-button invite-button--secondary"
          disabled={isAccepting}
          onClick={onDecline}
        >
          Не зараз
        </button>
      </div>
    </section>
  )
}

type InviteResultCardProps = {
  inviter: PublicUser
  result: InviteResult
  headingRef: Ref<HTMLHeadingElement>
}

/** The inviter's card after the question is settled: what became of it, and where to go now. */
export function InviteResultCard({ inviter, result, headingRef }: InviteResultCardProps) {
  const titleId = useId()

  return (
    <section className="invite-card" aria-labelledby={titleId}>
      <InviteWho inviter={inviter} badge={result.badge} />
      <div className="invite-card__heading">
        <h2 id={titleId} ref={headingRef} tabIndex={-1} className="invite-card__title">
          {result.title}
        </h2>
        <p className="invite-card__text">{result.text}</p>
      </div>
      <InviteActions links={result.links} />
    </section>
  )
}

type InviteNoticeCardProps = {
  notice: InviteNotice
  /** The server's or the browser's own words, under the explanation. */
  message?: string | null
  /** Drawn as the notice's `retryLabel`; a notice without one has nothing to ask again. */
  onRetry?: () => void
  headingRef?: Ref<HTMLHeadingElement>
}

/** A card without the inviter: an icon, what happened, and where to go from here. */
export function InviteNoticeCard({
  notice,
  message = null,
  onRetry,
  headingRef,
}: InviteNoticeCardProps) {
  const titleId = useId()
  const Icon = NOTICE_ICON[notice.icon]
  const canRetry = notice.retryLabel !== null && onRetry !== undefined

  return (
    <section
      className="invite-card invite-notice"
      aria-labelledby={titleId}
      role={notice.isAlert ? 'alert' : undefined}
    >
      <span
        className={cn('invite-notice__icon', NOTICE_TONE_CLASS[notice.tone])}
        aria-hidden="true"
      >
        <Icon />
      </span>
      <h2 id={titleId} ref={headingRef} tabIndex={-1} className="invite-notice__title">
        {notice.title}
      </h2>
      <p className="invite-notice__text">{notice.text}</p>
      {message !== null && <p className="invite-notice__message">{message}</p>}
      {(canRetry || notice.links.length > 0) && (
        <InviteActions links={notice.links}>
          {canRetry && (
            <button
              type="button"
              data-ui="button"
              className="invite-button invite-button--primary"
              onClick={onRetry}
            >
              {notice.retryLabel}
            </button>
          )}
        </InviteActions>
      )}
    </section>
  )
}
