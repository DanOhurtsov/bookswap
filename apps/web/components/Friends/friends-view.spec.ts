import type { Friend, FriendLoanSummary, FriendRequest } from '@bookswap/shared'
import {
  DEFAULT_FRIENDS_SORT,
  currentAnswers,
  bookCountLabel,
  friendsCount,
  friendsResultLabel,
  friendsTabHref,
  hasFriendsSearch,
  incomingRows,
  pendingIncomingCount,
  readFriendsTab,
  loanStatusView,
  sentDate,
  visibleFriends,
  type AnsweredRequest,
  type LoanStatusView,
} from './friends-view'

function friendOf(id: string, displayName: string, handle: string, friendsSince: string): Friend {
  return {
    user: { id, displayName, handle, avatarUrl: null },
    friendsSince,
    bookCount: 0,
    activeLoan: null,
  }
}

function requestOf(id: string, createdAt: string): FriendRequest {
  return {
    id,
    user: { id: `user-${id}`, displayName: `Людина ${id}`, handle: id, avatarUrl: null },
    createdAt,
  }
}

const location = (search: string, hash = '') => ({ pathname: '/friends', search, hash })

describe('readFriendsTab', () => {
  it.each([
    ['', 'friends'],
    ['?tab=requests', 'requests'],
    ['?tab=find', 'find'],
    ['?tab=friends', 'friends'],
    ['?tab=unknown', 'friends'],
  ])('reads %s as %s', (search, tab) => {
    expect(readFriendsTab(new URLSearchParams(search))).toBe(tab)
  })
})

describe('friendsTabHref', () => {
  it('writes a tab and keeps the other parameters and the fragment', () => {
    expect(friendsTabHref(location('?from=mail', '#top'), 'requests')).toBe(
      '/friends?from=mail&tab=requests#top',
    )
  })

  it('writes «Мої друзі» as the bare address', () => {
    expect(friendsTabHref(location('?tab=find'), 'friends')).toBe('/friends')
    expect(friendsTabHref(location('?tab=find&from=mail'), 'friends')).toBe('/friends?from=mail')
  })
})

describe('visibleFriends', () => {
  const friends = [
    friendOf('1', 'Тарас Литвин', 'taras', '2026-10-03T10:00:00.000Z'),
    friendOf('2', 'Андрій Шевчук', 'andrii', '2026-10-02T10:00:00.000Z'),
    friendOf('3', 'Ірина Лисенко', 'iryna_l', '2026-10-01T10:00:00.000Z'),
  ]
  const names = (list: Friend[]) => list.map((friend) => friend.user.displayName)

  it('keeps the API order for «Нещодавно додані»', () => {
    expect(names(visibleFriends(friends, '', 'recent'))).toEqual([
      'Тарас Литвин',
      'Андрій Шевчук',
      'Ірина Лисенко',
    ])
  })

  it('orders by name in Ukrainian collation', () => {
    expect(names(visibleFriends(friends, '', 'name'))).toEqual([
      'Андрій Шевчук',
      'Ірина Лисенко',
      'Тарас Литвин',
    ])
  })

  it('matches a part of the name in any case, and a nickname with or without «@»', () => {
    expect(names(visibleFriends(friends, '  ЛИТ ', 'recent'))).toEqual(['Тарас Литвин'])
    expect(names(visibleFriends(friends, '@iryna', 'recent'))).toEqual(['Ірина Лисенко'])
    expect(names(visibleFriends(friends, 'andrii', 'recent'))).toEqual(['Андрій Шевчук'])
    expect(visibleFriends(friends, 'марта', 'recent')).toEqual([])
  })

  it('does not reorder the list it was given', () => {
    visibleFriends(friends, '', 'name')

    expect(names(friends)[0]).toBe('Тарас Литвин')
  })
})

describe('hasFriendsSearch', () => {
  it('treats blanks and a bare «@» as no search', () => {
    expect(hasFriendsSearch('')).toBe(false)
    expect(hasFriendsSearch('   ')).toBe(false)
    expect(hasFriendsSearch('@')).toBe(false)
    expect(hasFriendsSearch('о')).toBe(true)
  })
})

describe('friendsCount and friendsResultLabel', () => {
  it.each([
    [0, '0 друзів'],
    [1, '1 друг'],
    [3, '3 друзі'],
    [5, '5 друзів'],
    [11, '11 друзів'],
    [21, '21 друг'],
    [23, '23 друзі'],
  ])('%i → %s', (count, label) => {
    expect(friendsCount(count)).toBe(label)
  })

  it('says how much of the list a search left, and how much is shown otherwise', () => {
    expect(friendsResultLabel(9, 23, '')).toBe('Показано 9 з 23 друзі')
    expect(friendsResultLabel(2, 23, 'ол')).toBe('Знайдено: 2 друзі')
  })
})

describe('incomingRows', () => {
  const newest = requestOf('a', '2026-11-03T10:00:00.000Z')
  const middle = requestOf('b', '2026-11-02T10:00:00.000Z')
  const oldest = requestOf('c', '2026-11-01T10:00:00.000Z')

  it('keeps an answered request in its place after it left the incoming list', () => {
    const answered: Record<string, AnsweredRequest> = {
      b: { request: middle, outcome: 'accepted', staleThrough: 0 },
    }

    expect(incomingRows({ revision: 1, incoming: [newest, oldest] }, answered)).toEqual([
      { kind: 'pending', request: newest },
      { kind: 'answered', request: middle, outcome: 'accepted' },
      { kind: 'pending', request: oldest },
    ])
  })

  it('shows an answered request once while the list still has it', () => {
    const answered: Record<string, AnsweredRequest> = {
      a: { request: newest, outcome: 'declined', staleThrough: 0 },
    }

    expect(incomingRows({ revision: 0, incoming: [newest, middle] }, answered)).toEqual([
      { kind: 'answered', request: newest, outcome: 'declined' },
      { kind: 'pending', request: middle },
    ])
  })

  it('shows a request sent again once, as waiting, when a read requested after the answer has it', () => {
    const answered: Record<string, AnsweredRequest> = {
      a: { request: newest, outcome: 'declined', staleThrough: 0 },
    }
    // The API reuses the friendship: the same id and the same `createdAt`.
    const sentAgain = { ...newest }

    expect(incomingRows({ revision: 1, incoming: [sentAgain, middle] }, answered)).toEqual([
      { kind: 'pending', request: sentAgain },
      { kind: 'pending', request: middle },
    ])
  })

  it('counts only the requests still waiting for an answer', () => {
    const answered: Record<string, AnsweredRequest> = {
      a: { request: newest, outcome: 'accepted', staleThrough: 2 },
    }

    expect(
      pendingIncomingCount({ revision: 2, incoming: [newest, middle, oldest] }, answered),
    ).toBe(2)
    expect(pendingIncomingCount({ revision: 3, incoming: [] }, answered)).toBe(0)
    expect(pendingIncomingCount({ revision: 3, incoming: [newest, middle] }, answered)).toBe(2)
  })
})

describe('currentAnswers', () => {
  const declined = requestOf('a', '2026-11-03T10:00:00.000Z')
  const accepted = requestOf('b', '2026-11-02T10:00:00.000Z')
  const answered: Record<string, AnsweredRequest> = {
    a: { request: declined, outcome: 'declined', staleThrough: 1 },
    b: { request: accepted, outcome: 'accepted', staleThrough: 1 },
  }

  it('returns the same answers while no fresh read lists an answered request', () => {
    expect(currentAnswers(answered, { revision: 1, incoming: [declined, accepted] })).toBe(answered)
    expect(currentAnswers(answered, { revision: 2, incoming: [] })).toBe(answered)
  })

  it('drops only the answers whose request a fresh read lists again', () => {
    expect(currentAnswers(answered, { revision: 2, incoming: [{ ...declined }] })).toEqual({
      b: answered.b,
    })
  })
})

describe('loanStatusView', () => {
  const loan = (overrides: Partial<FriendLoanSummary>): FriendLoanSummary => ({
    loanId: 'loan-1',
    state: 'LENDING',
    role: 'owner',
    status: 'HANDED_OVER',
    title: 'Дюна',
    dueAt: null,
    ...overrides,
  })
  const due = '2026-11-02T23:59:59.999Z'

  it.each<[Partial<FriendLoanSummary>, LoanStatusView]>([
    [
      { state: 'OVERDUE', dueAt: '2026-10-12T23:59:59.999Z' },
      { tone: 'overdue', text: 'Ваша «Дюна» — прострочено з 12.10.26' },
    ],
    [
      { state: 'OVERDUE', role: 'borrower', dueAt: '2026-10-12T23:59:59.999Z' },
      { tone: 'overdue', text: 'Поверніть «Дюна» — прострочено з 12.10.26' },
    ],
    [
      { state: 'CONFIRM', role: 'borrower', status: 'APPROVED' },
      { tone: 'confirm', text: 'Підтвердьте отримання: «Дюна»' },
    ],
    [
      { state: 'CONFIRM', role: 'borrower', status: 'PENDING_CONFIRMATION' },
      { tone: 'confirm', text: 'Підтвердьте позику: «Дюна»' },
    ],
    [
      { state: 'BORROWING', role: 'borrower' },
      { tone: 'borrowing', text: 'Ви позичаєте «Дюна»' },
    ],
    [
      { state: 'BORROWING', role: 'borrower', dueAt: due },
      { tone: 'borrowing', text: 'Ви позичаєте «Дюна» — до 02.11.26' },
    ],
    [
      { state: 'LENDING', dueAt: due },
      { tone: 'lending', text: 'Ваша «Дюна» — до 02.11.26' },
    ],
    [{ state: 'LENDING' }, { tone: 'lending', text: 'Ваша «Дюна» у друга' }],
    [
      { state: 'REQUEST', status: 'REQUESTED' },
      { tone: 'none', text: 'Просить «Дюна»' },
    ],
    [
      { state: 'REQUEST', status: 'APPROVED' },
      { tone: 'none', text: 'Домовилися про «Дюна»' },
    ],
    [
      { state: 'REQUEST', role: 'borrower', status: 'REQUESTED' },
      { tone: 'none', text: 'Ви просите «Дюна»' },
    ],
  ])('%o → %o', (overrides, view) => {
    expect(loanStatusView(loan(overrides))).toEqual(view)
  })

  it('says there is nothing when there is no open loan', () => {
    expect(loanStatusView(null)).toEqual({ tone: 'none', text: 'Немає активних позик' })
  })
})

describe('bookCountLabel', () => {
  it.each([
    [1, '1 книжка'],
    [3, '3 книжки'],
    [48, '48 книжок'],
    [0, '0 книжок'],
    [null, 'Бібліотека прихована'],
  ])('%o → %s', (count, label) => {
    expect(bookCountLabel(count)).toBe(label)
  })
})

describe('sentDate', () => {
  it('writes the day in digits, as the canvas does', () => {
    expect(sentDate(new Date(2026, 9, 20, 15, 0).toISOString())).toBe('20.10.26')
  })

  it('takes the reader’s day, not the UTC one, for a request sent just after midnight', () => {
    expect(sentDate(new Date(2026, 0, 2, 0, 30).toISOString())).toBe('02.01.26')
  })
})

describe('visibleFriends, «Спершу з активними позиками»', () => {
  const withLoan = (id: string, state: FriendLoanSummary['state'] | null): Friend => ({
    ...friendOf(id, id, id, '2026-08-20T10:00:00.000Z'),
    activeLoan:
      state === null
        ? null
        : { loanId: id, state, role: 'owner', status: 'HANDED_OVER', title: 'X', dueAt: null },
  })

  it('orders by the canvas priority and keeps the API order within one', () => {
    const friends = [
      withLoan('none-1', null),
      withLoan('lending', 'LENDING'),
      withLoan('request', 'REQUEST'),
      withLoan('confirm', 'CONFIRM'),
      withLoan('none-2', null),
      withLoan('overdue', 'OVERDUE'),
      withLoan('borrowing', 'BORROWING'),
    ]

    expect(visibleFriends(friends, '', 'active').map((friend) => friend.user.id)).toEqual([
      'overdue',
      'confirm',
      'borrowing',
      'lending',
      'none-1',
      'request',
      'none-2',
    ])
  })

  it('is the default order', () => {
    expect(DEFAULT_FRIENDS_SORT).toBe('active')
  })
})
