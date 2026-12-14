'use client'

import Link from 'next/link'
import type { Notification } from '@bookswap/shared'
import {
  BellIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  CircleXIcon,
  ClockIcon,
  Undo2Icon,
  UserPlusIcon,
  type LucideIcon,
} from 'lucide-react'
import {
  FriendRequestNotification,
  type FriendRequestActions,
} from '@/features/friend-requests/index.client'
import { cn } from '@/lib/utils'
import type { NotificationIcon, NotificationRowView } from '../model/notifications-view'

const ICONS: Readonly<Record<NotificationIcon, LucideIcon>> = {
  bell: BellIcon,
  friend: UserPlusIcon,
  alert: CircleAlertIcon,
  check: CircleCheckIcon,
  clock: ClockIcon,
  return: Undo2Icon,
  cross: CircleXIcon,
}

type NotificationRowProps = {
  row: NotificationRowView
  friendRequests: FriendRequestActions
  /** This row's own «Позначити прочитаним» is running. */
  markingRead: boolean
  /** Any page action is running: the button waits for it. */
  busy: boolean
  onOpen: (notification: Notification) => void
  onRead: (notification: Notification) => void
}

/**
 * One canvas row: the type's icon, the title — a link to the request or the loan, which marks the
 * row read — the time, a new row's dot, the neutral line and the row's own action. A row that leads
 * nowhere (a friendship) keeps a separate «Позначити прочитаним».
 */
export function NotificationRow({
  row,
  friendRequests,
  markingRead,
  busy,
  onOpen,
  onRead,
}: NotificationRowProps) {
  const { notification, href } = row
  const Icon = ICONS[row.icon]
  const friendRequest = notification.type === 'FRIEND_REQUESTED'
  const resolved =
    notification.requestStatus === 'answered' || notification.requestStatus === 'closed'

  return (
    <li className={cn('ntf-row', row.unread && 'ntf-row--unread')}>
      <span className="ntf-row__icon" data-icon={row.icon} aria-hidden="true">
        <Icon />
      </span>

      <div className="ntf-row__body">
        <div className="ntf-row__top">
          {href === undefined ? (
            <span className="ntf-row__title">{row.title}</span>
          ) : (
            <Link className="ntf-row__title" href={href} onClick={() => onOpen(notification)}>
              {row.title}
            </Link>
          )}
          <time className="ntf-row__time" dateTime={notification.createdAt}>
            {row.time}
          </time>
          {row.unread && (
            <>
              <span className="ntf-row__dot" aria-hidden="true" />
              <span className="sr-only">Непрочитане</span>
            </>
          )}
        </div>

        {(!friendRequest || !resolved) && <p className="ntf-row__text">{row.description}</p>}

        {row.canAnswer && href !== undefined && (
          <div className="ntf-row__actions">
            <Link
              className="ntf-button ntf-button--primary ntf-button--sm"
              href={href}
              onClick={() => onOpen(notification)}
            >
              Відповісти
            </Link>
          </div>
        )}

        {friendRequest && (
          <FriendRequestNotification notification={notification} actions={friendRequests} />
        )}

        {href === undefined && row.unread && (
          <div className="ntf-row__actions">
            <button
              type="button"
              className="ntf-button ntf-button--secondary ntf-button--sm"
              disabled={busy}
              onClick={() => onRead(notification)}
            >
              {markingRead ? 'Позначаю…' : 'Позначити прочитаним'}
            </button>
          </div>
        )}
      </div>
    </li>
  )
}
