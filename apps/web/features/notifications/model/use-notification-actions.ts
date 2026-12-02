'use client'

import { useState } from 'react'
import type { Notification } from '@bookswap/shared'
import { ApiRequestError, describeError } from '@/app/lib/api'
import { markAllNotificationsRead, markNotificationRead } from '@/app/lib/use-notifications'

export interface NotificationActions {
  /** `read-all` or `read:<id>` while that request runs: the page's buttons wait for it. */
  busyKey: string | undefined
  failure: Error | undefined
  /** «Позначити все прочитаним»: every notification, whatever the chips show. */
  markAllRead: () => void
  /** The separate «Позначити прочитаним» of a row with nowhere to lead. */
  markRead: (notification: Notification) => void
  /**
   * Opening a row (its title, «Відповісти») marks it read. Owned here, so no link can lead away and
   * forget it. The request is not awaited: the link navigates at once, and `markNotificationRead`
   * itself tells every reader — the bell included — that the list changed.
   */
  open: (notification: Notification) => void
}

export function useNotificationActions(reload: () => Promise<void>): NotificationActions {
  const [failure, setFailure] = useState<Error>()
  const [busyKey, setBusyKey] = useState<string>()

  async function run(key: string, action: () => Promise<void>): Promise<void> {
    setFailure(undefined)
    setBusyKey(key)

    try {
      await action()
      // `await`: without it the row would look unread for a moment after the buttons came back.
      await reload()
    } catch (error) {
      setFailure(asFailure(error))
    } finally {
      setBusyKey(undefined)
    }
  }

  return {
    busyKey,
    failure,
    markAllRead: () => void run('read-all', markAllNotificationsRead),
    markRead: (notification) =>
      void run(`read:${notification.id}`, () => markNotificationRead(notification.id)),
    open: (notification) => {
      if (notification.readAt !== null) return

      // Shown only if the page is still here, e.g. the link went to a new tab.
      markNotificationRead(notification.id).catch((error: unknown) => setFailure(asFailure(error)))
    },
  }
}

function asFailure(error: unknown): Error {
  return error instanceof ApiRequestError ? error : new Error(describeError(error))
}
