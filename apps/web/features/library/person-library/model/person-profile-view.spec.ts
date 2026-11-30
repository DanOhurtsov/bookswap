import type { FriendLoanSummary, PersonProfile } from '@bookswap/shared'
import { ApiRequestError } from '@/app/lib/api'
import {
  headerMeta,
  historyLines,
  isAccessRefusal,
  loanBannerOf,
  loanHref,
  profileViewOf,
  sinceMonth,
} from './person-profile-view'

const profile: PersonProfile = {
  user: { id: 'u', displayName: 'Тарас Литвин', handle: 'taras', avatarUrl: null },
  relation: 'FRIENDS',
  details: { city: 'Львів', bio: null, friendsSince: '2026-03-04T10:00:00.000Z' },
  loans: { total: 0, open: [], history: [] },
}

function loan(overrides: Partial<FriendLoanSummary>): FriendLoanSummary {
  return {
    loanId: 'loan-1',
    state: 'REQUEST',
    role: 'owner',
    status: 'REQUESTED',
    title: 'Сто років самотності',
    dueAt: '2026-11-30T23:59:59.999Z',
    ...overrides,
  }
}

describe('headerMeta', () => {
  it('reads as the canvas line for a friend', () => {
    expect(headerMeta(profile).join(' · ')).toBe('@taras · Львів · друзі з 03.2026')
  })

  it('is a nickname alone for anyone else (§9)', () => {
    expect(headerMeta({ ...profile, relation: 'NONE', details: null })).toEqual(['@taras'])
  })

  it('leaves out a city the friend did not give', () => {
    const noCity = {
      ...profile,
      details: { city: null, bio: null, friendsSince: '2026-03-04T10:00:00.000Z' },
    }

    expect(headerMeta(noCity)).toEqual(['@taras', 'друзі з 03.2026'])
  })
})

describe('loanBannerOf', () => {
  it('shows nothing without an open loan', () => {
    expect(loanBannerOf([])).toBeNull()
  })

  it('a request for my book: the canvas banner with «Відповісти» on that loan', () => {
    expect(loanBannerOf([loan({})])).toEqual({
      tone: 'confirm',
      lead: 'Запит на вашу книжку',
      text: '«Сто років самотності» · поверне до 30.11.26',
      action: 'Відповісти',
      href: '/loans?loanId=loan-1',
    })
  })

  it('anything else says what the card says, with a way to the loan from my side', () => {
    expect(
      loanBannerOf([
        loan({ state: 'CONFIRM', role: 'borrower', status: 'APPROVED', title: 'Дюна' }),
      ]),
    ).toEqual({
      tone: 'confirm',
      lead: null,
      text: 'Підтвердьте отримання: «Дюна»',
      action: 'Підтвердити',
      href: '/loans?loanId=loan-1&role=borrower',
    })
    expect(
      loanBannerOf([
        loan({
          state: 'OVERDUE',
          status: 'HANDED_OVER',
          title: '1984',
          dueAt: '2026-10-12T23:59:59.999Z',
        }),
      ]),
    ).toMatchObject({
      tone: 'overdue',
      text: 'Ваша «1984» — прострочено з 12.10.26',
      action: 'Відкрити позику',
    })
  })

  it('takes the first loan: the server has already ordered them by urgency', () => {
    const banner = loanBannerOf([
      loan({ loanId: 'a', state: 'OVERDUE', status: 'HANDED_OVER' }),
      loan({ loanId: 'b' }),
    ])

    expect(banner?.href).toBe('/loans?loanId=a')
  })
})

describe('historyLines, loanHref, sinceMonth', () => {
  it('names who borrowed what, and when it came back', () => {
    expect(
      historyLines([
        {
          loanId: 'a',
          role: 'borrower',
          title: 'Фундація',
          returnedAt: '2026-09-12T10:00:00.000Z',
        },
        { loanId: 'b', role: 'owner', title: 'Дюна', returnedAt: '2026-08-01T10:00:00.000Z' },
      ]),
    ).toEqual([
      { key: 'a', direction: 'in', text: 'Ви брали «Фундація»', when: 'повернуто 12.09.26' },
      { key: 'b', direction: 'out', text: 'У вас брали «Дюна»', when: 'повернуто 01.08.26' },
    ])
  })

  it('leads a borrower to their side of the loan', () => {
    expect(loanHref({ loanId: 'x y', role: 'owner' })).toBe('/loans?loanId=x%20y')
    expect(loanHref({ loanId: 'x', role: 'borrower' })).toBe('/loans?loanId=x&role=borrower')
  })

  it('says the month the friendship began', () => {
    expect(sinceMonth('2026-03-04T10:00:00.000Z')).toBe('03.2026')
  })
})

describe('profileViewOf: what the page may draw (BS-154 review)', () => {
  const refusal = (status: number) =>
    new ApiRequestError(status, { code: 'NOT_FOUND', message: 'Користувача не знайдено' })

  it('treats 403 and 404 as the server refusing, anything else as a failure that may pass', () => {
    expect(isAccessRefusal(refusal(403))).toBe(true)
    expect(isAccessRefusal(refusal(404))).toBe(true)
    expect(isAccessRefusal(refusal(500))).toBe(false)
    expect(isAccessRefusal(new Error('offline'))).toBe(false)
  })

  it('draws nothing of a refused profile', () => {
    expect(profileViewOf({ access: 'refused' }, null)).toEqual({ kind: 'unavailable' })
  })

  it('draws the latest profile granted, even under a failed re-read: it does not end access', () => {
    expect(profileViewOf({ access: 'granted', profile }, refusal(500))).toEqual({
      kind: 'ready',
      profile,
    })
  })

  it('waits for a first answer, and says why a first read failed', () => {
    expect(profileViewOf(undefined, null)).toEqual({ kind: 'loading' })
    expect(profileViewOf(undefined, refusal(500))).toEqual({
      kind: 'failed',
      message: 'Користувача не знайдено',
    })
    expect(profileViewOf(undefined, new Error('offline'))).toEqual({
      kind: 'failed',
      message: 'Не вдалося завантажити профіль',
    })
  })
})
