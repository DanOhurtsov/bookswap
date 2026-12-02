'use client'

import { BellIcon } from 'lucide-react'
import type { FriendRequestActions } from '@/features/friend-requests/index.client'
import type { NotificationsListView } from '../model/notifications-view'
import type { NotificationActions } from '../model/use-notification-actions'
import { NotificationRow } from './NotificationRow'

type NotificationsListProps = {
  view: NotificationsListView
  friendRequests: FriendRequestActions
  actions: NotificationActions
  /** «Показати всі» under an empty type chip: back to «Усі». */
  onShowAllTypes: () => void
  /** «Показати всі» when nothing is unread: «Лише непрочитані» off. */
  onShowRead: () => void
}

/** The loaded list: the day groups, or the empty state that says why there is nothing to show. */
export function NotificationsList({
  view,
  friendRequests,
  actions,
  onShowAllTypes,
  onShowRead,
}: NotificationsListProps) {
  switch (view.kind) {
    case 'empty':
      return (
        <div className="ntf-panel">
          <span className="ntf-panel__icon" aria-hidden="true">
            <BellIcon />
          </span>
          {/* The full stop keeps the sentence the page has always said. */}
          <h2>Сповіщень поки немає.</h2>
          <p>
            Тут з’являться запити на ваші книжки, відповіді друзів і нагадування про повернення.
          </p>
        </div>
      )

    case 'all-read':
      return (
        <div className="ntf-panel">
          <h2>Усе прочитано</h2>
          <p>Непрочитаних сповіщень немає.</p>
          <button type="button" className="ntf-button ntf-button--secondary" onClick={onShowRead}>
            Показати всі
          </button>
        </div>
      )

    case 'filtered-empty':
      return (
        <div className="ntf-panel">
          <h2>Тут поки порожньо</h2>
          <p>Сповіщень цього типу немає.</p>
          <button
            type="button"
            className="ntf-button ntf-button--secondary"
            onClick={onShowAllTypes}
          >
            Показати всі
          </button>
        </div>
      )

    case 'groups':
      return view.groups.map((group) => (
        <section key={group.group} className="ntf-group" aria-labelledby={`ntf-${group.group}`}>
          <h2 id={`ntf-${group.group}`} className="ntf-group__label">
            {group.label}
          </h2>
          <ul className="ntf-list">
            {group.rows.map((row) => (
              <NotificationRow
                key={row.notification.id}
                row={row}
                friendRequests={friendRequests}
                markingRead={actions.busyKey === `read:${row.notification.id}`}
                busy={actions.busyKey !== undefined}
                onOpen={actions.open}
                onRead={actions.markRead}
              />
            ))}
          </ul>
        </section>
      ))
  }
}
