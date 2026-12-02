'use client'

import { useNotificationPreferences } from '@/app/lib/use-notification-preferences'
import { channelSummary } from '../model/channel-summary'

/**
 * The desktop card «Куди надсилаємо» (canvas: desktop only; CSS hides it below 64rem). Its own read
 * of the preferences: a failure here says so inside the card and never holds the list back. The way
 * to the settings is the page's settings button — one link there, not a second one here.
 */
export function NotificationChannels() {
  const { state, reload } = useNotificationPreferences()

  return (
    <aside className="ntf-channels" aria-labelledby="ntf-channels-title">
      <h2 id="ntf-channels-title" className="ntf-channels__title">
        Куди надсилаємо
      </h2>

      {state.status === 'loading' && (
        <div className="ntf-channels__list" aria-busy="true" aria-label="Завантажуємо канали">
          {[0, 1, 2].map((line) => (
            <span key={line} className="ntf-sk ntf-channels__placeholder" />
          ))}
        </div>
      )}

      {state.status === 'error' && (
        <div className="ntf-channels__failure">
          <p>Не вдалося завантажити канали.</p>
          <button type="button" className="ntf-link-button" onClick={() => void reload()}>
            Оновити
          </button>
        </div>
      )}

      {state.status === 'ready' && (
        <dl className="ntf-channels__list">
          {channelSummary(state.data).map((row) => (
            <div key={row.channel} className="ntf-channels__row">
              <dt>{row.label}</dt>
              <dd data-tone={row.tone}>{row.status}</dd>
            </div>
          ))}
        </dl>
      )}
    </aside>
  )
}
