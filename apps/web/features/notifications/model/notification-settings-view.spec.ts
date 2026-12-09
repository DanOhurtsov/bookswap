import type { NotificationChannels } from '@bookswap/shared'
import { emailStatus, inAppStatus, telegramHint } from './notification-settings-view'

const on = { configured: true, connected: true, available: true }

function email(
  changes: Partial<NotificationChannels['email']> = {},
): NotificationChannels['email'] {
  return { ...on, address: 'me@example.com', verified: true, ...changes }
}

describe('рядки каналів', () => {
  it('застосунок активний завжди: ні налаштування, ні підключення не потребує', () => {
    expect(inAppStatus(on)).toEqual({ label: 'Активно', tone: 'ok' })
  })

  it('пошта показує стан підтвердження адреси', () => {
    expect(emailStatus(email())).toEqual({ label: 'Підтверджено', tone: 'ok' })
    expect(emailStatus(email({ verified: false, connected: false, available: false }))).toEqual({
      label: 'Не підтверджено',
      tone: 'warn',
    })
  })

  it('пошта, якої сервер не вміє надсилати, недоступна — підтвердження тут нічого не змінить', () => {
    const unsent = { configured: false, connected: false, available: false }

    expect(emailStatus(email({ ...unsent, verified: false }))).toEqual({
      label: 'Недоступно',
      tone: 'off',
    })
    expect(emailStatus(email({ ...unsent, verified: true }))).toEqual({
      label: 'Недоступно',
      tone: 'off',
    })
  })

  it('Telegram: підключений каже «Підключено», решта — що це за канал', () => {
    expect(telegramHint(on)).toBe('Підключено')
    expect(telegramHint({ configured: true, connected: false, available: false })).toBe(
      'Миттєві повідомлення в месенджер',
    )
    expect(telegramHint({ configured: false, connected: false, available: false })).toBe(
      'Миттєві повідомлення в месенджер',
    )
  })
})
