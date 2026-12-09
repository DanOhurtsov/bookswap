import type { ChannelAvailability, NotificationChannels } from '@bookswap/shared'

/**
 * `/notifications/settings` (canvas «Notification Settings Page upd»): what the channel rows say.
 * Pure, so the screen only renders it; which action a channel offers stays with
 * `telegramChannelAction` in `app/lib/notification-preferences.ts`.
 */

export type StatusTone = 'ok' | 'warn' | 'off'

export interface ChannelStatus {
  label: string
  tone: StatusTone
}

/** The in-app list needs neither setup nor a connection (`channels.inApp`). */
export function inAppStatus(inApp: ChannelAvailability): ChannelStatus {
  return inApp.available ? { label: 'Активно', tone: 'ok' } : { label: 'Недоступно', tone: 'off' }
}

/**
 * The «Пошта» row: the real address and whether it is confirmed (§6.1). A server that cannot send
 * mail at all says so first — no confirmation would change that.
 */
export function emailStatus(email: NotificationChannels['email']): ChannelStatus {
  if (!email.configured) return { label: 'Недоступно', tone: 'off' }

  return email.verified
    ? { label: 'Підтверджено', tone: 'ok' }
    : { label: 'Не підтверджено', tone: 'warn' }
}

/** The line under «Telegram». Why a bot that is not set up cannot be connected is a note of its own. */
export function telegramHint(telegram: ChannelAvailability): string {
  return telegram.connected ? 'Підключено' : 'Миттєві повідомлення в месенджер'
}
