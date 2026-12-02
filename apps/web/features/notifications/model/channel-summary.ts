import {
  NOTIFICATION_TYPE,
  isGuestResponseNotificationType,
  type NotificationPreferencesResponse,
  type NotificationType,
  type PreferenceChannel,
} from '@bookswap/shared'
import { CHANNEL_LABELS } from '@/app/lib/labels'
import { channelStates, toMatrix, type ChannelState } from '@/app/lib/notification-preferences'

export interface ChannelSummaryRow {
  channel: PreferenceChannel
  label: string
  status: string
  /** `on`: something is delivered there; `off`: nothing is, for whatever reason. */
  tone: 'on' | 'off'
}

/**
 * The desktop «Куди надсилаємо» card: one line per channel from the real preferences (§7.6).
 *
 * A channel that cannot deliver says why — not set up on the server, not connected, an address not
 * confirmed — in the order `channelStates` keeps for the settings page. One that can says how many
 * of its types are on: all, some or none. Telegram never carries a guest's answer (10i.3), so «all»
 * there means all the types it can carry.
 */
export function channelSummary(data: NotificationPreferencesResponse): ChannelSummaryRow[] {
  const matrix = toMatrix(data.preferences, data.channels.telegram.connected)

  return channelStates(data.channels).map((state): ChannelSummaryRow => {
    const row = { channel: state.channel, label: CHANNEL_LABELS[state.channel] }

    if (!state.available) {
      return { ...row, status: unavailableStatus(state, data.channels.email.verified), tone: 'off' }
    }

    const types = NOTIFICATION_TYPE.filter((type) => carries(state.channel, type))
    const enabled = types.filter((type) => matrix[type][state.channel]).length

    if (enabled === 0) return { ...row, status: 'Вимкнено', tone: 'off' }

    return { ...row, status: enabled === types.length ? 'Увімкнено' : 'Частково', tone: 'on' }
  })
}

function carries(channel: PreferenceChannel, type: NotificationType): boolean {
  return channel !== 'TELEGRAM' || !isGuestResponseNotificationType(type)
}

function unavailableStatus(state: ChannelState, emailVerified: boolean): string {
  if (!state.configured) return 'Недоступно'
  // The API reports an unconfirmed address as a disconnected email: say what can be done about it.
  if (state.channel === 'EMAIL' && !emailVerified) return 'Адресу не підтверджено'
  if (!state.connected) return 'Не підключено'

  return 'Недоступно'
}
