import {
  NOTIFICATION_TYPE,
  type NotificationChannels,
  type NotificationPreference,
  type NotificationPreferencesResponse,
} from '@bookswap/shared'
import { channelSummary } from './channel-summary'

const on = { configured: true, connected: true, available: true }

function response(
  channels: Partial<NotificationChannels> = {},
  preferences: NotificationPreference[] = [],
): NotificationPreferencesResponse {
  return {
    preferences,
    channels: {
      inApp: on,
      email: { ...on, address: 'me@example.com', verified: true },
      telegram: { configured: true, connected: false, available: false },
      ...channels,
    },
  }
}

const statuses = (data: NotificationPreferencesResponse) =>
  channelSummary(data).map((row) => [row.label, row.status, row.tone])

describe('«Куди надсилаємо»', () => {
  it('за дефолтами §7.6: застосунок — усе, пошта — частково, Telegram не підключено', () => {
    expect(statuses(response())).toEqual([
      ['У застосунку', 'Увімкнено', 'on'],
      ['Пошта', 'Частково', 'on'],
      ['Telegram', 'Не підключено', 'off'],
    ])
  })

  it('підключений Telegram «Увімкнено»: відповіді гостя туди не йдуть ніколи й не роблять його частковим', () => {
    const telegram = { configured: true, connected: true, available: true }

    expect(statuses(response({ telegram }))[2]).toEqual(['Telegram', 'Увімкнено', 'on'])
  })

  it('усі клітинки каналу вимкнено — «Вимкнено»', () => {
    const off = NOTIFICATION_TYPE.map((type) => ({
      type,
      channel: 'IN_APP' as const,
      enabled: false,
    }))

    expect(statuses(response({}, off))[0]).toEqual(['У застосунку', 'Вимкнено', 'off'])
  })

  it('канал, що не доставить, каже чому: бот не налаштований, адресу не підтверджено', () => {
    const data = response({
      email: {
        configured: true,
        connected: false,
        available: false,
        address: 'me@example.com',
        verified: false,
      },
      telegram: { configured: false, connected: false, available: false },
    })

    expect(statuses(data).slice(1)).toEqual([
      ['Пошта', 'Адресу не підтверджено', 'off'],
      ['Telegram', 'Недоступно', 'off'],
    ])
  })
})
