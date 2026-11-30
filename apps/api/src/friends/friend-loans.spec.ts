import type { FriendLoanSummary } from '@bookswap/shared'
import {
  byUrgency,
  mostUrgentByPerson,
  openLoanSummaries,
  toLoanSummary,
  type PairLoanRow,
} from './friend-loans'

const ME = 'me'
const FRIEND = 'friend'
const NOW = new Date('2026-11-30T12:00:00.000Z')

function loan(overrides: Partial<PairLoanRow> = {}): PairLoanRow {
  return {
    id: 'loan-1',
    ownerId: ME,
    borrowerId: FRIEND,
    status: 'HANDED_OVER',
    dueAt: null,
    copy: { edition: { work: { title: '1984' } } },
    ...overrides,
  }
}

const borrowed = { ownerId: FRIEND, borrowerId: ME }

describe('toLoanSummary', () => {
  it.each([
    ['REQUESTED', 'owner', 'REQUEST'],
    ['REQUESTED', 'borrower', 'REQUEST'],
    ['APPROVED', 'owner', 'REQUEST'],
    ['APPROVED', 'borrower', 'CONFIRM'],
    ['PENDING_CONFIRMATION', 'owner', 'LENDING'],
    ['PENDING_CONFIRMATION', 'borrower', 'CONFIRM'],
    ['HANDED_OVER', 'owner', 'LENDING'],
    ['HANDED_OVER', 'borrower', 'BORROWING'],
  ] as const)('%s as %s is %s', (status, role, state) => {
    const row = loan({ status, ...(role === 'borrower' ? borrowed : {}) })

    expect(toLoanSummary(row, ME, NOW)).toMatchObject({ state, role, status })
  })

  it('derives overdue from the due day, whichever side holds the book (§5.2)', () => {
    const dueAt = new Date('2026-10-12T23:59:59.999Z')

    expect(toLoanSummary(loan({ dueAt }), ME, NOW)).toEqual({
      loanId: 'loan-1',
      state: 'OVERDUE',
      role: 'owner',
      status: 'HANDED_OVER',
      title: '1984',
      dueAt: '2026-10-12T23:59:59.999Z',
    })
    expect(toLoanSummary(loan({ dueAt, ...borrowed }), ME, NOW)?.state).toBe('OVERDUE')
  })

  it('is not overdue before the due day passes, nor without one', () => {
    const dueAt = new Date('2026-12-01T00:00:00.000Z')

    expect(toLoanSummary(loan({ dueAt }), ME, NOW)?.state).toBe('LENDING')
    expect(toLoanSummary(loan({ dueAt: null }), ME, NOW)?.state).toBe('LENDING')
  })

  it('only HANDED_OVER is ever overdue: a late approved loan still waits for the borrower', () => {
    const dueAt = new Date('2026-10-01T00:00:00.000Z')

    expect(toLoanSummary(loan({ status: 'APPROVED', dueAt, ...borrowed }), ME, NOW)?.state).toBe(
      'CONFIRM',
    )
  })

  it.each(['RETURNED', 'REJECTED', 'CANCELLED', 'LOST', 'DECLINED'] as const)(
    'summarizes no closed loan: %s',
    (status) => {
      expect(toLoanSummary(loan({ status }), ME, NOW)).toBeNull()
    },
  )
})

describe('byUrgency', () => {
  const summary = (overrides: Partial<FriendLoanSummary>): FriendLoanSummary => ({
    loanId: 'a',
    state: 'LENDING',
    role: 'owner',
    status: 'HANDED_OVER',
    title: '1984',
    dueAt: null,
    ...overrides,
  })

  it('follows the canvas order: overdue, confirm, borrowing, lending, request', () => {
    const order = ['REQUEST', 'LENDING', 'OVERDUE', 'BORROWING', 'CONFIRM'] as const
    const sorted = order.map((state) => summary({ state, loanId: state })).sort(byUrgency)

    expect(sorted.map((item) => item.state)).toEqual([
      'OVERDUE',
      'CONFIRM',
      'BORROWING',
      'LENDING',
      'REQUEST',
    ])
  })

  it('puts the nearest due day first within a state, a loan without one last', () => {
    const sorted = [
      summary({ loanId: 'none' }),
      summary({ loanId: 'late', dueAt: '2026-12-20T00:00:00.000Z' }),
      summary({ loanId: 'soon', dueAt: '2026-12-02T00:00:00.000Z' }),
    ].sort(byUrgency)

    expect(sorted.map((item) => item.loanId)).toEqual(['soon', 'late', 'none'])
  })
})

describe('openLoanSummaries and mostUrgentByPerson', () => {
  const rows = [
    loan({ id: 'request', status: 'REQUESTED' }),
    loan({ id: 'overdue', dueAt: new Date('2026-11-01T00:00:00.000Z'), ...borrowed }),
    loan({ id: 'returned', status: 'RETURNED' }),
    loan({ id: 'other', ownerId: 'someone', borrowerId: ME }),
  ]

  it('drops closed loans and orders the open ones', () => {
    expect(openLoanSummaries(rows.slice(0, 3), ME, NOW).map((item) => item.loanId)).toEqual([
      'overdue',
      'request',
    ])
  })

  it('keeps one summary per person, from loans with that person only', () => {
    const urgent = mostUrgentByPerson(rows, ME, NOW)

    expect(urgent.get(FRIEND)?.loanId).toBe('overdue')
    expect(urgent.get('someone')?.loanId).toBe('other')
    expect(urgent.size).toBe(2)
  })

  it('ignores a guest loan: it has no person on the other side', () => {
    expect(mostUrgentByPerson([loan({ borrowerId: null })], ME, NOW).size).toBe(0)
  })
})
