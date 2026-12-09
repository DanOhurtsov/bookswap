import {
  DIGEST_NOTIFICATION_TYPE,
  NOTIFICATION_TYPE,
  isDigestNotificationType,
  isGuestResponseNotificationType,
  type ChannelAvailability,
  type NotificationChannels,
  type NotificationPreference,
  type NotificationType,
  type PreferenceChannel,
  type TelegramLinkResponse,
} from '@bookswap/shared'
import { CHANNEL_LABELS, NOTIFICATION_TYPE_LABELS } from '@/app/lib/labels'
import {
  changedCells,
  toggleCell,
  type ChannelState,
  type PreferenceMatrix,
} from '@/app/lib/notification-preferences'

/**
 * `/notifications/settings` (canvas «Notification Settings Page upd»): what the channel rows and the
 * matrix «Про що повідомляти» say. Pure, so the screen only renders it. The matrix itself — merging
 * defaults, the changed cells, which column is editable — stays in `app/lib/notification-preferences.ts`.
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

/**
 * Where linking Telegram stands on this page (§7.4): no link asked for, a link that still works, or
 * one past its ten minutes. `left` is the countdown, `null` once the link has expired.
 */
export type LinkPhase = 'none' | 'live' | 'expired'

export function linkPhase(link: TelegramLinkResponse | undefined, left: number | null): LinkPhase {
  if (link === undefined) return 'none'

  return left === null ? 'expired' : 'live'
}

/** The line under «Telegram». Why a bot that is not set up cannot be connected is a note of its own. */
export function telegramHint(telegram: ChannelAvailability, phase: LinkPhase): string {
  if (telegram.connected) return 'Підключено'

  return phase === 'live' ? 'Чекаємо на підтвердження…' : 'Миттєві повідомлення в месенджер'
}

/** A channel column of the matrix: its name and, when it cannot deliver yet, why. */
export interface ChannelColumn {
  channel: PreferenceChannel
  label: string
  note: string | undefined
}

/**
 * The header of the desktop and tablet table (the phone names the channel on every chip). The note
 * repeats in two words what the «Канали» card says in full: the email column stays editable while
 * the address is unconfirmed, Telegram's does not until it is linked.
 */
export function channelColumns(states: readonly ChannelState[]): ChannelColumn[] {
  return states.map((state) => ({
    channel: state.channel,
    label: CHANNEL_LABELS[state.channel],
    note: columnNote(state),
  }))
}

function columnNote(state: ChannelState): string | undefined {
  if (state.available) return undefined
  if (!state.configured) return 'недоступно'
  if (state.channel === 'EMAIL') return 'не підтверджено'

  return 'не підключено'
}

export interface EventCell {
  channel: PreferenceChannel
  /** The channel's name, shown on the phone's chip under the event. */
  label: string
  /** Event and channel together: a checkbox read alone still says what it turns on. */
  ariaLabel: string
  checked: boolean
  disabled: boolean
}

export interface EventRow {
  type: NotificationType
  title: string
  hint: string | undefined
  cells: EventCell[]
}

interface EventRowsInput {
  matrix: PreferenceMatrix
  states: readonly ChannelState[]
  /** A request is under way: nothing changes under it. */
  busy: boolean
}

/**
 * Every type of `NOTIFICATION_TYPE`, in its order, each with all three channels. A cell is locked
 * while a request runs, in a column that cannot be edited now (`ChannelState.editable`), and in
 * Telegram for a guest's answer — never available there (10i.3), linked chat or not. In-app stays
 * editable per event: it is on by default, not always on (§7.6).
 */
export function eventRows({ matrix, states, busy }: EventRowsInput): EventRow[] {
  return NOTIFICATION_TYPE.map((type) => ({
    type,
    title: NOTIFICATION_TYPE_LABELS[type],
    hint: eventHint(type),
    cells: states.map((state) => ({
      channel: state.channel,
      label: CHANNEL_LABELS[state.channel],
      ariaLabel: `${NOTIFICATION_TYPE_LABELS[type]} — ${CHANNEL_LABELS[state.channel]}`,
      checked: matrix[type][state.channel],
      disabled:
        busy ||
        !state.editable ||
        (state.channel === 'TELEGRAM' && isGuestResponseNotificationType(type)),
    })),
  }))
}

/** When a reminder comes: the digest task's window, the same three days the profile names (PROF-08). */
const REMINDER_TIMING: Partial<Record<NotificationType, string>> = {
  LOAN_DUE_SOON: 'За 3 дні до терміну повернення',
  LOAN_DUE_SOON_OWNER: 'За 3 дні до терміну повернення ваших книжок',
}

const DIGEST_HINT = 'одним дайджестом або повідомленням'

function eventHint(type: NotificationType): string | undefined {
  if (isGuestResponseNotificationType(type)) {
    return 'Пошта — лише загальне нагадування без подробиць; Telegram недоступний'
  }

  if (!isDigestNotificationType(type)) return undefined

  const timing = REMINDER_TIMING[type]

  return timing === undefined ? capitalize(DIGEST_HINT) : `${timing} — ${DIGEST_HINT}`
}

function capitalize(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`
}

/**
 * §7.5: the second group never goes out at once — an active reader would turn the bot into spam,
 * and it would be muted together with what matters. Names every digest type, however many there are
 * (BS-148 added a third).
 */
export function digestNote(): string {
  const quoted = DIGEST_NOTIFICATION_TYPE.map((type) => `«${NOTIFICATION_TYPE_LABELS[type]}»`)
  const last = quoted.pop()
  const names = quoted.length === 0 ? (last ?? '') : `${quoted.join(', ')} і ${last ?? ''}`

  return `${names} — щоденним дайджестом: одне повідомлення на всі книжки, а не по одному на кожну.`
}

export interface SaveBarInput {
  /** Any of the form's requests is under way. */
  busy: boolean
  saving: boolean
  /** The last save failed and its banner is on screen. */
  failed: boolean
  changes: number
}

export interface SaveBarView {
  /** «Зберегти»; «Зберігаю…» while saving; after a failed save, the canvas's «Спробувати ще раз». */
  label: string
  /** Both buttons: nothing to save or undo, or another request under way. */
  disabled: boolean
  /** Unsaved changes keep the bar at the bottom of the screen: the matrix is long. */
  sticky: boolean
}

/**
 * «Зберегти» and «Скасувати зміни» under the matrix. After a failure the same button is the retry:
 * it sends the same changes, which the form kept, so a second button that does the same would only
 * ask the person which one to press.
 */
export function saveBar({ busy, saving, failed, changes }: SaveBarInput): SaveBarView {
  let label = 'Зберегти'

  if (saving) label = 'Зберігаю…'
  else if (failed) label = 'Спробувати ще раз'

  return { label, disabled: busy || changes === 0, sticky: changes > 0 }
}

/**
 * What the person sees ticked: the saved matrix with their unsaved changes laid over it.
 *
 * The form keeps the changed cells, never a whole matrix of its own: a fresh answer from the server
 * (after «перевірити», a save, Telegram linked or unlinked) is the base they go on. A whole matrix
 * kept locally would put its stale copy of every untouched cell back over the server's new values.
 */
export function withChanges(
  saved: PreferenceMatrix,
  changes: readonly NotificationPreference[],
): PreferenceMatrix {
  let matrix = saved

  for (const { type, channel, enabled } of changes) {
    if (matrix[type][channel] !== enabled) matrix = toggleCell(matrix, type, channel)
  }

  return matrix
}

/**
 * The unsaved changes that still mean something on a fresh answer: a cell the server now holds as
 * the person set it (their save went through) is no longer a change.
 *
 * Telegram linked or unlinked: its column's changes go, the rest stay. Each such tick was made for
 * the other state of the channel — locked then or locked now — and is not the person's choice for
 * this one; mail and the in-app list did not change, and neither did what was chosen for them.
 */
export function rebaseChanges(
  changes: readonly NotificationPreference[],
  fresh: PreferenceMatrix,
  { telegramChanged }: { telegramChanged: boolean },
): NotificationPreference[] {
  const kept = telegramChanged ? changes.filter((change) => change.channel !== 'TELEGRAM') : changes

  return changedCells(fresh, withChanges(fresh, kept))
}
