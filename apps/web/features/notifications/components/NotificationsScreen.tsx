'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { CheckCheckIcon, ChevronLeftIcon, SettingsIcon } from 'lucide-react'
import { useGuestRedirect } from '@/app/lib/use-login-redirect'
import { useNotifications } from '@/app/lib/use-notifications'
import { useSession } from '@/app/lib/use-session'
import { FormStatus } from '@/components/Form/FormStatus'
import { useFriendRequestActions } from '@/features/friend-requests/index.client'
import {
  NOTIFICATION_FILTERS,
  notificationsListView,
  unreadSummary,
  type NotificationFilter,
} from '../model/notifications-view'
import { useNotificationActions } from '../model/use-notification-actions'
import { NotificationChannels } from './NotificationChannels'
import { NotificationsList } from './NotificationsList'

/**
 * `/notifications` (canvas «Notifications Page upd», §7 and §8): the in-app notification centre. The
 * guard lives here, the centre below it, so nothing reads the list before there is a signed-in user.
 */
export function NotificationsScreen() {
  const { state: session } = useSession()

  useGuestRedirect(session.status)

  if (session.status === 'loading') {
    return (
      <Shell>
        <p className="status status--pending">Перевіряю сесію…</p>
      </Shell>
    )
  }

  if (session.status === 'error') {
    return (
      <Shell>
        <FormStatus error={new Error(session.message)} />
      </Shell>
    )
  }

  if (session.status !== 'authenticated') {
    return (
      <Shell>
        <p className="status status--pending">Потрібен вхід. Переадресовую…</p>
      </Shell>
    )
  }

  return <NotificationsCentre />
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="page canvas-theme notifications-page">
      <h1>Сповіщення</h1>
      {children}
    </main>
  )
}

function NotificationsCentre() {
  const [filter, setFilter] = useState<NotificationFilter>('all')
  // «Лише непрочитані» is the API's own filter (`?unread=true`); the type chips filter on the client.
  const [unreadOnly, setUnreadOnly] = useState(false)

  const { state, reload } = useNotifications(unreadOnly)
  const notifications = state.status === 'ready' ? state.data.notifications : undefined
  const friendRequests = useFriendRequestActions(notifications)
  const actions = useNotificationActions(reload)

  // `unreadCount` comes with the list and counts every notification, whatever is filtered (§8).
  const unreadCount = state.status === 'ready' ? state.data.unreadCount : 0

  return (
    <main className="page canvas-theme notifications-page">
      <div className="ntf-layout">
        <div className="ntf-main">
          <div className="ntf-head">
            {/* The phone canvas header: back to the home page, before the title. CSS hides it from
                a tablet up, where the app's navigation is in view. */}
            <Link href="/" className="ntf-back" aria-label="Назад">
              <ChevronLeftIcon aria-hidden="true" />
            </Link>
            <div className="ntf-head__text">
              <h1>Сповіщення</h1>
              {state.status === 'ready' && (
                <p className="ntf-head__count" aria-live="polite">
                  {unreadSummary(unreadCount)}
                </p>
              )}
            </div>

            <div className="ntf-head__actions">
              <button
                type="button"
                className="ntf-button ntf-button--secondary ntf-mark-all"
                disabled={actions.busyKey !== undefined || unreadCount === 0}
                onClick={actions.markAllRead}
              >
                <CheckCheckIcon aria-hidden="true" />
                <span className="ntf-mark-all__label">
                  {actions.busyKey === 'read-all' ? 'Позначаю…' : 'Позначити все прочитаним'}
                </span>
              </button>
              {/* The navbar panel has no settings entry: the way there is bell → «Усі сповіщення» → here. */}
              <Link
                href="/notifications/settings"
                className="ntf-button ntf-button--secondary ntf-button--icon"
                aria-label="Налаштування сповіщень"
              >
                <SettingsIcon aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="ntf-filters">
            <div className="ntf-chips" role="group" aria-label="Тип сповіщень">
              {NOTIFICATION_FILTERS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className="ntf-chip"
                  aria-pressed={filter === option.value}
                  onClick={() => setFilter(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              role="switch"
              className="ntf-switch"
              aria-checked={unreadOnly}
              onClick={() => setUnreadOnly((value) => !value)}
            >
              <span className="ntf-switch__track" aria-hidden="true" />
              Лише непрочитані
            </button>
          </div>

          <FormStatus error={actions.failure} />

          {state.status === 'loading' && <NotificationsSkeleton />}

          {state.status === 'error' && (
            <div className="ntf-panel ntf-panel--error" role="alert">
              <h2>Не вдалося завантажити сповіщення</h2>
              <p>{state.message}</p>
              <button
                type="button"
                className="ntf-button ntf-button--secondary"
                onClick={() => void reload()}
              >
                Спробувати ще раз
              </button>
            </div>
          )}

          {notifications !== undefined && (
            <NotificationsList
              view={notificationsListView({ notifications, filter, unreadOnly, now: new Date() })}
              friendRequests={friendRequests}
              actions={actions}
              onShowAllTypes={() => setFilter('all')}
              onShowRead={() => setUnreadOnly(false)}
            />
          )}
        </div>

        <NotificationChannels />
      </div>
    </main>
  )
}

/** The canvas skeleton: five rows of an icon circle and two lines. */
function NotificationsSkeleton() {
  return (
    <div
      className="ntf-list ntf-list--skeleton"
      aria-busy="true"
      aria-label="Завантажуємо сповіщення"
    >
      {[0, 1, 2, 3, 4].map((line) => (
        <div key={line} className="ntf-row">
          <span className="ntf-sk ntf-row__icon" />
          <span className="ntf-row__body">
            <span className="ntf-sk ntf-sk--title" />
            <span className="ntf-sk ntf-sk--text" />
          </span>
        </div>
      ))}
    </div>
  )
}
