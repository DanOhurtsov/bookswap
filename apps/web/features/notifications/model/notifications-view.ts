import {
  isGuestResponseNotificationType,
  type Notification,
  type NotificationType,
} from '@bookswap/shared'
import { NOTIFICATION_TYPE_LABELS } from '@/app/lib/labels'

/**
 * `/notifications` (canvas «Notifications Page upd»): what a row says, where it leads, which chip
 * shows it and under which day it stands. Pure, so the screen only renders it.
 */

/** The canvas chips. A type belongs to exactly one, so «Усі» is the sum of the other three. */
export type NotificationCategory = 'requests' | 'loans' | 'friends'

export type NotificationFilter = 'all' | NotificationCategory

export const NOTIFICATION_FILTERS: readonly { value: NotificationFilter; label: string }[] = [
  { value: 'all', label: 'Усі' },
  { value: 'requests', label: 'Запити' },
  { value: 'loans', label: 'Позики' },
  { value: 'friends', label: 'Друзі' },
]

/** The canvas icon set; the tone (colour) goes with the icon. */
export type NotificationIcon = 'bell' | 'friend' | 'alert' | 'check' | 'clock' | 'return' | 'cross'

interface NotificationKind {
  category: NotificationCategory
  icon: NotificationIcon
  /**
   * A neutral line under the title. The payload carries ids only (§4.8) — no book, no person — so
   * the line says what happened in general words, never a name it cannot know.
   */
  description: string
}

/**
 * The canvas files «Запит погоджено» under «Позики» and «Запит відхилено» under «Запити»: an
 * approved request has become a loan, a rejected one stays a request that went nowhere.
 */
const NOTIFICATION_KINDS: Readonly<Record<NotificationType, NotificationKind>> = {
  LOAN_REQUESTED: {
    category: 'requests',
    icon: 'bell',
    description: 'Запит на вашу книжку чекає на відповідь',
  },
  LOAN_REJECTED: {
    category: 'requests',
    icon: 'cross',
    description: 'Запит на позику не погоджено',
  },
  LOAN_APPROVED: {
    category: 'loans',
    icon: 'check',
    description: 'Запит на позику погоджено — домовтеся про передачу',
  },
  LOAN_CANCELLED: { category: 'loans', icon: 'cross', description: 'Погоджену позику скасовано' },
  LOAN_HANDED_OVER: {
    category: 'loans',
    icon: 'check',
    description: 'Передачу книжки зафіксовано',
  },
  LOAN_RETURNED: {
    category: 'loans',
    icon: 'return',
    description: 'Повернення книжки зафіксовано',
  },
  LOAN_DUE_SOON: {
    category: 'loans',
    icon: 'clock',
    description: 'Термін повернення позиченої книжки наближається',
  },
  LOAN_OVERDUE: {
    category: 'loans',
    icon: 'alert',
    description: 'Термін повернення позиченої книжки минув',
  },
  LOAN_DUE_SOON_OWNER: {
    category: 'loans',
    icon: 'clock',
    description: 'Термін повернення вашої книжки наближається',
  },
  LOAN_RECORD_PROPOSED: {
    category: 'loans',
    icon: 'bell',
    description: 'Підтвердьте або відхиліть запис про передачу книжки',
  },
  LOAN_RECORD_AMENDED: {
    category: 'loans',
    icon: 'bell',
    description: 'Дати в записі про передачу змінено',
  },
  LOAN_RECORD_CONFIRMED: {
    category: 'loans',
    icon: 'check',
    description: 'Запис про передачу книжки підтверджено',
  },
  LOAN_RECORD_DECLINED: {
    category: 'loans',
    icon: 'cross',
    description: 'Запис про передачу книжки не підтверджено',
  },
  LOAN_RECORD_WITHDRAWN: {
    category: 'loans',
    icon: 'cross',
    description: 'Запис про передачу книжки скасовано',
  },
  GUEST_LOAN_RECEIVED: {
    category: 'loans',
    icon: 'check',
    description: 'Відповідь на запит підтвердження гостьової позики',
  },
  GUEST_LOAN_DENIED: {
    category: 'loans',
    icon: 'alert',
    description: 'Відповідь на запит підтвердження гостьової позики',
  },
  FRIEND_REQUESTED: {
    category: 'friends',
    icon: 'friend',
    description: 'Запит у друзі чекає на відповідь',
  },
  FRIEND_ACCEPTED: { category: 'friends', icon: 'friend', description: 'Тепер ви друзі' },
}

export function notificationCategory(type: NotificationType): NotificationCategory {
  return NOTIFICATION_KINDS[type].category
}

/**
 * Where opening the row leads, or `undefined` for a row with nowhere to go (a friendship).
 *
 * §4.8: the payload carries ids, so the link is built from them and leads to the very loan rather
 * than a list it still has to be found in. Stage 10 (10i.3): a guest's answer leads to its
 * confirmation request among the guest loans, not to a registered loan. BS-148: an owner's reminder
 * about a guest loan — guest loans have their own screen.
 */
export function notificationHref(notification: Notification): string | undefined {
  const { payload } = notification
  const confirmationId = isGuestResponseNotificationType(notification.type)
    ? payload.confirmationId
    : undefined

  if (confirmationId !== undefined) {
    return `/loans/guest?confirmationId=${encodeURIComponent(confirmationId)}`
  }

  if (payload.loanId === undefined) return undefined

  const loanPath = payload.guestLoan === 'true' ? '/loans/guest' : '/loans'

  return `${loanPath}?loanId=${encodeURIComponent(payload.loanId)}`
}

/** The neutral line plus what the payload does say: how many books (a digest), until when. */
export function notificationDescription(notification: Notification): string {
  if (notification.requestStatus === 'answered') return 'На запит уже надано відповідь.'
  if (notification.requestStatus === 'closed') return 'Запит більше не очікує відповіді.'

  const parts = [NOTIFICATION_KINDS[notification.type].description]
  const count = Number(notification.payload.count)
  const dueDate = calendarDayLabel(notification.payload.dueDate)

  if (Number.isInteger(count) && count > 1) parts.push(`Книжок: ${String(count)}`)
  if (dueDate !== undefined) parts.push(`Термін — ${dueDate}`)

  return parts.join(' · ')
}

/** `YYYY-MM-DD` (a calendar day, BS-148 `dueDate`) as `DD.MM.YYYY`, without a time zone shift. */
function calendarDayLabel(day: string | undefined): string | undefined {
  const match = day === undefined ? null : /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)

  return match === null ? undefined : `${match[3]}.${match[2]}.${match[1]}`
}

/** In display order: a group never repeats, whatever order the list came in. */
const DAY_GROUPS = ['today', 'yesterday', 'earlier'] as const

export type DayGroup = (typeof DAY_GROUPS)[number]

const DAY_GROUP_LABELS: Readonly<Record<DayGroup, string>> = {
  today: 'Сьогодні',
  yesterday: 'Вчора',
  earlier: 'Раніше',
}

/**
 * The reader's LOCAL calendar day, not a 24-hour window and not UTC: at 00:05 a notification from
 * 23:55 is «Вчора», and one from ten minutes later is «Сьогодні». A time ahead of `now` (a server
 * clock a little ahead of the device's) still counts as today.
 */
export function dayGroupOf(createdAt: string, now: Date): DayGroup {
  const day = localDayStart(new Date(createdAt))
  const today = localDayStart(now)

  if (day >= today) return 'today'

  // Built from the calendar fields, not «minus 24 hours»: a day around a DST change is 23 or 25 hours.
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime()

  return day >= yesterday ? 'yesterday' : 'earlier'
}

function localDayStart(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

/** Today and yesterday show the clock time — the heading names the day; anything older its date. */
export function notificationTime(createdAt: string, group: DayGroup): string {
  const date = new Date(createdAt)

  return group === 'earlier'
    ? date.toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit', year: '2-digit' })
    : date.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })
}

export interface NotificationRowView {
  notification: Notification
  title: string
  description: string
  href: string | undefined
  icon: NotificationIcon
  time: string
  unread: boolean
  /**
   * Reading an outstanding request leaves it answerable. The server reports when it has closed.
   */
  canAnswer: boolean
}

export interface NotificationGroupView {
  group: DayGroup
  label: string
  rows: NotificationRowView[]
}

export type NotificationsListView =
  | { kind: 'groups'; groups: NotificationGroupView[] }
  /** Nothing at all: the account has no notifications yet. */
  | { kind: 'empty' }
  /** «Лише непрочитані» and nothing is unread. */
  | { kind: 'all-read' }
  /** There are notifications, but none of the chosen type. */
  | { kind: 'filtered-empty' }

export interface NotificationsListInput {
  /** The list as the server sent it — already only the unread ones under «Лише непрочитані». */
  notifications: readonly Notification[]
  filter: NotificationFilter
  unreadOnly: boolean
  now: Date
}

/**
 * The type filter runs here, on the loaded list: the API filters by `unread` only. «Сьогодні» comes
 * first and each group keeps the server's order (`createdAt DESC`), newest first.
 */
export function notificationsListView({
  notifications,
  filter,
  unreadOnly,
  now,
}: NotificationsListInput): NotificationsListView {
  if (notifications.length === 0) return { kind: unreadOnly ? 'all-read' : 'empty' }

  const shown =
    filter === 'all'
      ? notifications
      : notifications.filter((notification) => notificationCategory(notification.type) === filter)

  if (shown.length === 0) return { kind: 'filtered-empty' }

  const groups = DAY_GROUPS.map((group) => ({
    group,
    label: DAY_GROUP_LABELS[group],
    rows: [] as NotificationRowView[],
  }))

  for (const notification of shown) {
    const group = dayGroupOf(notification.createdAt, now)

    groups[DAY_GROUPS.indexOf(group)]?.rows.push(rowView(notification, group))
  }

  return { kind: 'groups', groups: groups.filter((group) => group.rows.length > 0) }
}

function rowView(notification: Notification, group: DayGroup): NotificationRowView {
  const href = notificationHref(notification)
  const unread = notification.readAt === null

  return {
    notification,
    title: NOTIFICATION_TYPE_LABELS[notification.type],
    description: notificationDescription(notification),
    href,
    icon: NOTIFICATION_KINDS[notification.type].icon,
    time: notificationTime(notification.createdAt, group),
    unread,
    canAnswer:
      notification.type === 'LOAN_REQUESTED' &&
      href !== undefined &&
      (notification.requestStatus === 'pending' || notification.requestStatus === undefined),
  }
}

/** The line under the heading, from the API's `unreadCount` — never from the filtered list. */
export function unreadSummary(unreadCount: number): string {
  return unreadCount > 0 ? `Непрочитаних: ${String(unreadCount)}` : 'Усе прочитано'
}
