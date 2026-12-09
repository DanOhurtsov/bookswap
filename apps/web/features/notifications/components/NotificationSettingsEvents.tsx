'use client'

import {
  DIGEST_NOTIFICATION_TYPE,
  NOTIFICATION_TYPE,
  isDigestNotificationType,
  isGuestResponseNotificationType,
  type NotificationChannels,
  type NotificationType,
  type PreferenceChannel,
} from '@bookswap/shared'
import { CHANNEL_LABELS, NOTIFICATION_TYPE_LABELS } from '@/app/lib/labels'
import { channelStates } from '@/app/lib/notification-preferences'
import type { NotificationSettingsForm } from '../model/use-notification-settings'

type EventsProps = {
  channels: NotificationChannels
  form: NotificationSettingsForm
}

/** The matrix «тип події × канал» (§7.6) with «Зберегти» and «Скасувати зміни». */
export function NotificationSettingsEvents({ channels, form }: EventsProps) {
  const states = channelStates(channels)
  const busy = form.busy !== undefined

  return (
    <section>
      <h2>Що надсилати</h2>
      <p className="lede">
        Кожен канал вмикається окремо. Вимкнені всюди події не зникають — вони просто нікуди не
        надсилаються й не потрапляють у список на сайті.
      </p>

      <div className="matrix-scroll">
        <table className="matrix">
          <thead>
            <tr>
              <th scope="col">Подія</th>
              {states.map((channel) => (
                <th key={channel.channel} scope="col">
                  {CHANNEL_LABELS[channel.channel]}
                  <span className="matrix__detail">{channel.detail}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {NOTIFICATION_TYPE.map((type) => (
              <tr key={type}>
                <th scope="row">
                  {NOTIFICATION_TYPE_LABELS[type]}
                  {isDigestNotificationType(type) && (
                    <span className="matrix__detail">одним дайджестом або повідомленням</span>
                  )}
                  {isGuestResponseNotificationType(type) && (
                    <span className="matrix__detail">
                      пошта — лише загальне нагадування без подробиць; Telegram недоступний
                    </span>
                  )}
                </th>
                {states.map((channel) => (
                  <td key={channel.channel}>
                    <Cell
                      type={type}
                      channel={channel.channel}
                      checked={form.matrix[type][channel.channel]}
                      disabled={
                        busy ||
                        !channel.editable ||
                        (channel.channel === 'TELEGRAM' && isGuestResponseNotificationType(type))
                      }
                      onToggle={() => {
                        form.toggle(type, channel.channel)
                      }}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* §7.5: the second group must never go out at once — an active reader would turn the bot
          into spam, and it would be muted together with what matters. */}
      <p className="field__hint">
        {quotedList(DIGEST_NOTIFICATION_TYPE.map((type) => NOTIFICATION_TYPE_LABELS[type]))} —
        щоденним дайджестом: одне повідомлення на всі книжки, а не по одному на кожну.
      </p>

      <div className="actions">
        <button type="button" disabled={busy || form.pending.length === 0} onClick={form.save}>
          {form.busy === 'save' ? 'Зберігаю…' : 'Зберегти'}
        </button>
        <button
          type="button"
          className="button--ghost"
          disabled={busy || form.pending.length === 0}
          onClick={form.reset}
        >
          Скасувати зміни
        </button>
      </div>
    </section>
  )
}

type CellProps = {
  type: NotificationType
  channel: PreferenceChannel
  checked: boolean
  disabled: boolean
  onToggle: () => void
}

/**
 * A checkbox without a visible label: its label is the row and column headers. Hence `aria-label`:
 * without it a screen reader in a table cell would say just «checkbox, not checked», and the link to
 * the event and the channel would be lost.
 */
function Cell({ type, channel, checked, disabled, onToggle }: CellProps) {
  const label = `${NOTIFICATION_TYPE_LABELS[type]} — ${CHANNEL_LABELS[channel]}`

  return (
    <input
      type="checkbox"
      checked={checked}
      disabled={disabled}
      aria-label={label}
      onChange={onToggle}
    />
  )
}

/** «A», «B» і «C» — the digest types, however many there are (BS-148 added a third). */
function quotedList(items: readonly string[]): string {
  const quoted = items.map((item) => `«${item}»`)
  const last = quoted.pop()

  if (last === undefined) return ''

  return quoted.length === 0 ? last : `${quoted.join(', ')} і ${last}`
}
