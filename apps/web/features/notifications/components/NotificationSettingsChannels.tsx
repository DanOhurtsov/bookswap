'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { BellIcon, MailIcon } from 'lucide-react'
import type {
  ChannelAvailability,
  NotificationChannels,
  TelegramLinkResponse,
} from '@bookswap/shared'
import { CHANNEL_LABELS } from '@/app/lib/labels'
import {
  formatCountdown,
  linkTimeLeftMs,
  telegramChannelAction,
} from '@/app/lib/notification-preferences'
import {
  emailStatus,
  inAppStatus,
  telegramHint,
  type ChannelStatus,
} from '../model/notification-settings-view'
import type { NotificationSettingsForm } from '../model/use-notification-settings'

type ChannelsProps = {
  channels: NotificationChannels
  form: NotificationSettingsForm
}

/** The canvas card «Канали»: in-app, the email address and its confirmation, Telegram. */
export function NotificationSettingsChannels({ channels, form }: ChannelsProps) {
  return (
    <section className="nst-card" aria-labelledby="nst-channels-title">
      <div className="nst-card__head">
        <h2 id="nst-channels-title">Канали</h2>
      </div>

      <ChannelRow
        icon={<BellIcon />}
        tone="app"
        title={CHANNEL_LABELS.IN_APP}
        hint="Список на цьому сайті"
        aside={<StatusChip status={inAppStatus(channels.inApp)} />}
      />

      <ChannelRow
        icon={<MailIcon />}
        tone="email"
        title={CHANNEL_LABELS.EMAIL}
        hint={channels.email.address}
        aside={<StatusChip status={emailStatus(channels.email)} />}
      >
        {/* The column stays editable (`channelStates`): the choice is kept and works from the
            moment the address is confirmed — forbidding it in advance would be a circle (§6.1). */}
        {!channels.email.verified && (
          <p className="nst-note">
            Пошту не підтверджено — листи не надсилаємо. Налаштування листів нижче можна змінювати:
            вони почнуть діяти після підтвердження адреси.
          </p>
        )}
      </ChannelRow>

      <TelegramRow telegram={channels.telegram} form={form} />
    </section>
  )
}

type ChannelRowProps = {
  icon: ReactNode
  tone: 'app' | 'email' | 'telegram'
  title: string
  hint: string
  aside: ReactNode
  children?: ReactNode
}

function ChannelRow({ icon, tone, title, hint, aside, children }: ChannelRowProps) {
  return (
    <div className="nst-channel">
      <span className="nst-channel__icon" data-tone={tone} aria-hidden="true">
        {icon}
      </span>
      <div className="nst-channel__text">
        <h3>{title}</h3>
        <p>{hint}</p>
      </div>
      {aside}
      {children}
    </div>
  )
}

function StatusChip({ status }: { status: ChannelStatus }) {
  return (
    <span className="nst-status" data-tone={status.tone}>
      {status.label}
    </span>
  )
}

type TelegramProps = {
  telegram: ChannelAvailability
  form: NotificationSettingsForm
}

function TelegramRow({ telegram, form }: TelegramProps) {
  return (
    <ChannelRow
      icon={<TelegramIcon />}
      tone="telegram"
      title={CHANNEL_LABELS.TELEGRAM}
      hint={telegramHint(telegram)}
      aside={<TelegramAction telegram={telegram} form={form} />}
    >
      {form.link !== undefined && !telegram.connected && (
        <TelegramLinkPrompt key={form.link.deepLink} link={form.link} onCheck={form.checkLink} />
      )}

      {!telegram.configured && (
        <p className="nst-note nst-note--neutral">
          Telegram-бот не налаштований на цьому сервері, тож підключити його зараз неможливо. Решта
          каналів працює як звичайно.
        </p>
      )}
    </ChannelRow>
  )
}

/**
 * The one action that changes something. A channel the server has not set up gets no button at
 * all: «Підключити» where there is nothing to connect to is a promise the page cannot keep. The
 * order `connected` → `configured` lives in the tested `telegramChannelAction`, not in branches here.
 */
function TelegramAction({ telegram, form }: TelegramProps) {
  const disabled = form.busy !== undefined

  switch (telegramChannelAction(telegram)) {
    case 'unlink':
      return (
        <button
          type="button"
          data-ui="button"
          className="library-button nst-button"
          disabled={disabled}
          onClick={form.askUnlink}
        >
          Відключити
        </button>
      )
    case 'unavailable':
      return <StatusChip status={{ label: 'Недоступно', tone: 'off' }} />
    case 'connect':
      return (
        <button
          type="button"
          data-ui="button"
          className="library-button nst-button"
          disabled={disabled}
          onClick={form.connect}
        >
          Підключити
        </button>
      )
  }
}

/**
 * The bot link with a live countdown (§7.4: a 10-minute TTL).
 *
 * An expired link is REMOVED rather than left clickable: it would look working and end in the bot's
 * refusal, and the person would blame the service, not the ten minutes. Only the link itself goes —
 * the warning stays until the person presses «Підключити» again. Whether the link has expired is
 * derived from `link.expiresAt` alone, never a state someone else can take away from under it.
 *
 * `key={link.deepLink}` at the call site is not cosmetic: a new link has a new one-time token, while
 * `expiresAt` could coincide to the millisecond. Without a new key React would keep this instance,
 * the `useState` initialiser would not run again, and the old countdown (or «expired» of the PREVIOUS
 * link) would stay on screen until the first tick, up to a second.
 */
function TelegramLinkPrompt({
  link,
  onCheck,
}: {
  link: TelegramLinkResponse
  onCheck: () => void
}) {
  const [left, setLeft] = useState(() => linkTimeLeftMs(link.expiresAt, Date.now()))

  useEffect(() => {
    const timer = setInterval(() => {
      const remaining = linkTimeLeftMs(link.expiresAt, Date.now())

      setLeft(remaining)

      // No point ticking on: `remaining` is `null` for good until a new link replaces this one.
      if (remaining === null) clearInterval(timer)
    }, 1000)

    return () => {
      clearInterval(timer)
    }
  }, [link.expiresAt])

  if (left === null) {
    return (
      <div className="alert alert--warn" role="status">
        <p>Посилання протухло. Натисніть «Підключити» ще раз.</p>
      </div>
    )
  }

  return (
    <div className="alert alert--warn" role="status">
      <p>
        Відкрийте бота й натисніть Start. Посилання спрацює один раз і діє ще{' '}
        <strong>{formatCountdown(left)}</strong>.
      </p>
      <p>
        {/* A plain link, not an automatic redirect: the person should see where it goes, and
            browsers block a jump into an app from code each in their own way. */}
        <a href={link.deepLink} target="_blank" rel="noreferrer">
          Відкрити Telegram
        </a>
      </p>
      <p>
        <button type="button" className="button--link" onClick={onCheck}>
          Я натиснув Start — перевірити
        </button>
      </p>
    </div>
  )
}

/** Telegram's paper plane (lucide has no brand marks); the canvas draws the same one. */
function TelegramIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.7 4.3 3.4 11c-1.2.5-1.1 1.2-.2 1.5l4.4 1.4 1.7 5.2c.2.6.4.8.9.8.4 0 .6-.2.9-.5l2.2-2.1 4.6 3.4c.8.5 1.4.2 1.6-.8l2.9-13.7c.3-1.2-.4-1.7-1.7-1.3ZM9 13.6l8.5-5.4c.4-.2.8 0 .5.3l-7 6.4-.3 3.2L9 13.6Z" />
    </svg>
  )
}
