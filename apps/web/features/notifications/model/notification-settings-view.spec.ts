import { NOTIFICATION_TYPE, type NotificationChannels } from '@bookswap/shared'
import { channelStates, toMatrix } from '@/app/lib/notification-preferences'
import {
  channelColumns,
  digestNote,
  emailStatus,
  eventRows,
  inAppStatus,
  telegramHint,
} from './notification-settings-view'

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

function channels(changes: Partial<NotificationChannels> = {}): NotificationChannels {
  return {
    inApp: on,
    email: email(),
    telegram: { configured: true, connected: false, available: false },
    ...changes,
  }
}

function rowsOf(of: NotificationChannels, busy = false) {
  return eventRows({
    matrix: toMatrix([], of.telegram.connected),
    states: channelStates(of),
    busy,
  })
}

function cell(of: NotificationChannels, type: string, channel: string, busy = false) {
  const found = rowsOf(of, busy)
    .find((row) => row.type === type)
    ?.cells.find((item) => item.channel === channel)

  if (found === undefined) throw new Error(`Немає клітинки ${type} × ${channel}`)

  return found
}

describe('матриця «Про що повідомляти»', () => {
  it('усі типи NOTIFICATION_TYPE у їхньому порядку, кожен — з трьома каналами', () => {
    const rows = rowsOf(channels())

    expect(rows.map((row) => row.type)).toEqual([...NOTIFICATION_TYPE])
    for (const row of rows) {
      expect(row.cells.map((item) => item.channel)).toEqual(['IN_APP', 'EMAIL', 'TELEGRAM'])
    }
  })

  it('кожен прапорець однозначно називає подію й канал', () => {
    const names = rowsOf(channels()).flatMap((row) => row.cells.map((item) => item.ariaLabel))

    expect(new Set(names).size).toBe(NOTIFICATION_TYPE.length * 3)
    expect(cell(channels(), 'LOAN_REQUESTED', 'EMAIL')).toMatchObject({
      label: 'Пошта',
      ariaLabel: 'У вас просять книжку — Пошта',
    })
  })

  it('«У застосунку» керований для кожної події й увімкнений за замовчуванням', () => {
    for (const row of rowsOf(channels())) {
      expect(row.cells[0]).toMatchObject({ channel: 'IN_APP', checked: true, disabled: false })
    }
  })

  it('Telegram без прив’язки заблокований, після прив’язки — керований', () => {
    expect(cell(channels(), 'LOAN_REQUESTED', 'TELEGRAM').disabled).toBe(true)
    expect(cell(channels({ telegram: on }), 'LOAN_REQUESTED', 'TELEGRAM')).toMatchObject({
      checked: true,
      disabled: false,
    })
  })

  it('відповіді гостя: Telegram недоступний завжди, навіть із прив’язаним чатом', () => {
    for (const type of ['GUEST_LOAN_RECEIVED', 'GUEST_LOAN_DENIED']) {
      expect(cell(channels({ telegram: on }), type, 'TELEGRAM')).toMatchObject({
        checked: false,
        disabled: true,
      })
      expect(cell(channels({ telegram: on }), type, 'EMAIL')).toMatchObject({
        checked: true,
        disabled: false,
      })
    }
  })

  it('непідтверджена пошта лишає поштову колонку керованою', () => {
    const unverified = channels({
      email: email({ verified: false, connected: false, available: false }),
    })

    expect(cell(unverified, 'LOAN_REQUESTED', 'EMAIL').disabled).toBe(false)
  })

  it('під час запиту заблоковано все', () => {
    const cells = rowsOf(channels({ telegram: on }), true).flatMap((row) => row.cells)

    expect(cells.every((item) => item.disabled)).toBe(true)
  })

  it('підказки: строки нагадувань, дайджест і загальний лист гостю', () => {
    const hints = Object.fromEntries(rowsOf(channels()).map((row) => [row.type, row.hint]))

    expect(hints).toMatchObject({
      LOAN_DUE_SOON: 'За 3 дні до терміну повернення — одним дайджестом або повідомленням',
      LOAN_DUE_SOON_OWNER:
        'За 3 дні до терміну повернення ваших книжок — одним дайджестом або повідомленням',
      LOAN_OVERDUE: 'Одним дайджестом або повідомленням',
      GUEST_LOAN_RECEIVED: 'Пошта — лише загальне нагадування без подробиць; Telegram недоступний',
      GUEST_LOAN_DENIED: 'Пошта — лише загальне нагадування без подробиць; Telegram недоступний',
    })
    expect(hints.LOAN_REQUESTED).toBeUndefined()
  })

  it('дайджест називає всі три дайджестові типи', () => {
    expect(digestNote()).toBe(
      '«Скоро повертати», «Термін минув» і «Скоро мають повернути вашу книжку» — щоденним дайджестом: одне повідомлення на всі книжки, а не по одному на кожну.',
    )
  })
})

describe('колонки матриці', () => {
  it('недоставний канал пояснює чому; доставний — без примітки', () => {
    const notes = (of: NotificationChannels) =>
      channelColumns(channelStates(of)).map((column) => [column.label, column.note])

    expect(notes(channels())).toEqual([
      ['У застосунку', undefined],
      ['Пошта', undefined],
      ['Telegram', 'не підключено'],
    ])
    expect(
      notes(
        channels({
          email: email({ verified: false, connected: false, available: false }),
          telegram: { configured: false, connected: false, available: false },
        }),
      ),
    ).toEqual([
      ['У застосунку', undefined],
      ['Пошта', 'не підтверджено'],
      ['Telegram', 'недоступно'],
    ])
  })
})
