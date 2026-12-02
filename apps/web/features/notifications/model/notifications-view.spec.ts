import type { Notification, NotificationType } from '@bookswap/shared'
import {
  dayGroupOf,
  notificationDescription,
  notificationHref,
  notificationTime,
  notificationsListView,
  unreadSummary,
  type NotificationsListView,
} from './notifications-view'

/** Local wall-clock time: the rules are about the reader's calendar day, whatever the zone. */
const local = (month: number, day: number, hour: number, minute = 0, year = 2026): Date =>
  new Date(year, month - 1, day, hour, minute)

function notification(
  id: string,
  type: NotificationType,
  createdAt: Date,
  overrides: Partial<Notification> = {},
): Notification {
  return {
    id,
    type,
    payload: { loanId: `loan-${id}` },
    readAt: null,
    createdAt: createdAt.toISOString(),
    ...overrides,
  }
}

const read = { readAt: '2026-12-01T00:00:00.000Z' }

function groupsOf(view: NotificationsListView): { label: string; ids: string[] }[] {
  if (view.kind !== 'groups') throw new Error(`Очікувалися групи, а не «${view.kind}»`)

  return view.groups.map((group) => ({
    label: group.label,
    ids: group.rows.map((row) => row.notification.id),
  }))
}

describe('групування за локальною календарною датою', () => {
  it('о 00:05 сповіщення з 23:55 — «Вчора», а з 00:01 — «Сьогодні»', () => {
    const now = local(12, 2, 0, 5)

    expect(dayGroupOf(local(12, 2, 0, 1).toISOString(), now)).toBe('today')
    expect(dayGroupOf(local(12, 1, 23, 55).toISOString(), now)).toBe('yesterday')
    expect(dayGroupOf(local(12, 1, 0, 0).toISOString(), now)).toBe('yesterday')
    expect(dayGroupOf(local(11, 30, 23, 59).toISOString(), now)).toBe('earlier')
  })

  it('о 23:59 усе з поточної доби — «Сьогодні», хоч минуло майже 24 години', () => {
    const now = local(12, 2, 23, 59)

    expect(dayGroupOf(local(12, 2, 0, 0).toISOString(), now)).toBe('today')
    expect(dayGroupOf(local(12, 1, 23, 59).toISOString(), now)).toBe('yesterday')
  })

  it('1 січня 31 грудня — «Вчора»: межа року й місяця не ламає рахунку', () => {
    const now = local(1, 1, 0, 10, 2027)

    expect(dayGroupOf(local(12, 31, 23, 50).toISOString(), now)).toBe('yesterday')
    expect(dayGroupOf(local(12, 30, 23, 50).toISOString(), now)).toBe('earlier')
  })

  it('час трохи попереду годинника пристрою лишається «Сьогодні»', () => {
    const now = local(12, 2, 23, 59)

    expect(dayGroupOf(local(12, 3, 0, 1).toISOString(), now)).toBe('today')
  })

  it('групи йдуть «Сьогодні → Вчора → Раніше», а всередині — порядок сервера, від найновіших', () => {
    const now = local(12, 2, 0, 5)
    const view = notificationsListView({
      notifications: [
        notification('today-late', 'LOAN_REQUESTED', local(12, 2, 0, 3)),
        notification('today-early', 'LOAN_APPROVED', local(12, 2, 0, 1)),
        notification('yesterday-late', 'LOAN_RETURNED', local(12, 1, 23, 55)),
        notification('yesterday-early', 'LOAN_OVERDUE', local(12, 1, 8, 0)),
        notification('older', 'LOAN_REJECTED', local(11, 28, 12, 0)),
      ],
      filter: 'all',
      unreadOnly: false,
      now,
    })

    expect(groupsOf(view)).toEqual([
      { label: 'Сьогодні', ids: ['today-late', 'today-early'] },
      { label: 'Вчора', ids: ['yesterday-late', 'yesterday-early'] },
      { label: 'Раніше', ids: ['older'] },
    ])
  })

  it('день, якого немає в списку, не дає порожнього заголовка', () => {
    const view = notificationsListView({
      notifications: [notification('older', 'LOAN_RETURNED', local(11, 20, 9, 0))],
      filter: 'all',
      unreadOnly: false,
      now: local(12, 2, 10, 0),
    })

    expect(groupsOf(view)).toEqual([{ label: 'Раніше', ids: ['older'] }])
  })

  it('сьогодні й учора показують годину, раніше — дату', () => {
    expect(notificationTime(local(12, 2, 9, 5).toISOString(), 'today')).toBe('09:05')
    expect(notificationTime(local(12, 1, 18, 20).toISOString(), 'yesterday')).toBe('18:20')
    expect(notificationTime(local(11, 8, 18, 20).toISOString(), 'earlier')).toBe('08.11.26')
  })
})

describe('фільтри типів поверх «Лише непрочитані»', () => {
  const now = local(12, 2, 12, 0)
  const all = [
    notification('request', 'LOAN_REQUESTED', local(12, 2, 11, 0)),
    notification('rejected', 'LOAN_REJECTED', local(12, 2, 10, 0), read),
    notification('approved', 'LOAN_APPROVED', local(12, 2, 9, 0), read),
    notification('guest', 'GUEST_LOAN_RECEIVED', local(12, 2, 8, 0)),
    notification('record', 'LOAN_RECORD_PROPOSED', local(12, 2, 7, 0)),
    notification('friend', 'FRIEND_REQUESTED', local(12, 2, 6, 0), { payload: {} }),
    notification('accepted', 'FRIEND_ACCEPTED', local(12, 2, 5, 0), { payload: {}, ...read }),
  ]
  // What `?unread=true` answers for the same account.
  const unread = all.filter((item) => item.readAt === null)

  const ids = (view: NotificationsListView): string[] => groupsOf(view).flatMap((g) => g.ids)

  it.each([
    ['all', false, ['request', 'rejected', 'approved', 'guest', 'record', 'friend', 'accepted']],
    ['requests', false, ['request', 'rejected']],
    ['loans', false, ['approved', 'guest', 'record']],
    ['friends', false, ['friend', 'accepted']],
    ['all', true, ['request', 'guest', 'record', 'friend']],
    ['requests', true, ['request']],
    ['loans', true, ['guest', 'record']],
    ['friends', true, ['friend']],
  ] as const)('«%s» з «Лише непрочитані» = %s', (filter, unreadOnly, expected) => {
    const view = notificationsListView({
      notifications: unreadOnly ? unread : all,
      filter,
      unreadOnly,
      now,
    })

    expect(ids(view)).toEqual(expected)
  })

  it('тип без жодного сповіщення — «filtered-empty», а не «немає сповіщень»', () => {
    const onlyLoans = [notification('approved', 'LOAN_APPROVED', local(12, 2, 9, 0))]

    expect(
      notificationsListView({ notifications: onlyLoans, filter: 'friends', unreadOnly: false, now })
        .kind,
    ).toBe('filtered-empty')
    expect(
      notificationsListView({ notifications: onlyLoans, filter: 'friends', unreadOnly: true, now })
        .kind,
    ).toBe('filtered-empty')
  })

  it('порожній список: «empty» без фільтра непрочитаних, «all-read» — з ним, хоч який тип обрано', () => {
    expect(
      notificationsListView({ notifications: [], filter: 'all', unreadOnly: false, now }).kind,
    ).toBe('empty')
    expect(
      notificationsListView({ notifications: [], filter: 'loans', unreadOnly: true, now }).kind,
    ).toBe('all-read')
  })
})

describe('рядок', () => {
  const at = local(12, 2, 9, 0)

  it('веде до запиту, звичайної чи гостьової позики; дружба нікуди не веде', () => {
    expect(notificationHref(notification('r', 'LOAN_REQUESTED', at))).toBe('/loans?loanId=loan-r')
    expect(
      notificationHref(
        notification('g', 'GUEST_LOAN_DENIED', at, {
          payload: { loanId: 'loan-g', confirmationId: 'conf-g' },
        }),
      ),
    ).toBe('/loans/guest?confirmationId=conf-g')
    expect(
      notificationHref(
        notification('o', 'LOAN_DUE_SOON_OWNER', at, {
          payload: { loanId: 'loan-o', guestLoan: 'true' },
        }),
      ),
    ).toBe('/loans/guest?loanId=loan-o')
    expect(
      notificationHref(notification('f', 'FRIEND_REQUESTED', at, { payload: { actorId: 'u' } })),
    ).toBeUndefined()
  })

  it('опис — нейтральний рядок і те, що є в payload: кількість книжок і термін', () => {
    expect(notificationDescription(notification('r', 'LOAN_REQUESTED', at))).toBe(
      'Запит на вашу книжку чекає на відповідь',
    )
    expect(
      notificationDescription(
        notification('d', 'LOAN_OVERDUE', at, { payload: { loanId: 'l', count: '3' } }),
      ),
    ).toBe('Термін повернення позиченої книжки минув · Книжок: 3')
    expect(
      notificationDescription(
        notification('o', 'LOAN_DUE_SOON_OWNER', at, {
          payload: { loanId: 'l', count: '1', dueDate: '2026-12-05' },
        }),
      ),
    ).toBe('Термін повернення вашої книжки наближається · Термін — 05.12.2026')
  })

  it('«Відповісти» — на запит на книжку з посиланням, прочитаний чи ні; readAt керує лише оформленням', () => {
    const view = notificationsListView({
      notifications: [
        notification('new', 'LOAN_REQUESTED', at),
        notification('old', 'LOAN_REQUESTED', at, read),
        notification('nowhere', 'LOAN_REQUESTED', at, { payload: {} }),
        notification('approved', 'LOAN_APPROVED', at),
      ],
      filter: 'all',
      unreadOnly: false,
      now: local(12, 2, 12, 0),
    })

    if (view.kind !== 'groups') throw new Error('Очікувалися групи')

    expect(
      view.groups[0]?.rows.map((row) => [row.notification.id, row.canAnswer, row.unread, row.href]),
    ).toEqual([
      ['new', true, true, '/loans?loanId=loan-new'],
      ['old', true, false, '/loans?loanId=loan-old'],
      ['nowhere', false, true, undefined],
      ['approved', false, true, '/loans?loanId=loan-approved'],
    ])
  })

  it('лічильник під заголовком — з unreadCount відповіді', () => {
    expect(unreadSummary(2)).toBe('Непрочитаних: 2')
    expect(unreadSummary(0)).toBe('Усе прочитано')
  })
})
