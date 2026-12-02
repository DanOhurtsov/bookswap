import { anonymousHistoryEntrySchema } from '@bookswap/shared'
import { namedEntry } from '../own-book.test-helpers'
import { toCopyHistoryView } from './copy-history-view'

const TODAY = '2026-12-02'

describe('toCopyHistoryView', () => {
  it('lists only loans in which the book changed hands, the newest first', () => {
    const view = toCopyHistoryView(
      [
        namedEntry({ loanId: 'old', handedAt: '2026-01-10T10:00:00.000Z' }),
        namedEntry({ loanId: 'rejected', status: 'REJECTED', handedAt: null, returnedAt: null }),
        namedEntry({ loanId: 'new', handedAt: '2026-06-02T12:00:00.000Z' }),
      ],
      TODAY,
    )

    expect(view.rows.map((row) => row.key)).toEqual(['new', 'old'])
    expect(view.countLabel).toBe('Позичали 2 рази')
  })

  it('says how a returned loan ended: on time, late by days, or with no term at all', () => {
    const note = (overrides: Parameters<typeof namedEntry>[0]) =>
      toCopyHistoryView([namedEntry(overrides)], TODAY).rows[0]?.note

    expect(note({ dueAt: '2026-06-30', returnedAt: '2026-06-28T12:00:00.000Z' })).toBe(
      'Повернено вчасно',
    )
    expect(note({ dueAt: '2026-02-05', returnedAt: '2026-02-08T12:00:00.000Z' })).toBe(
      'Повернено на 3 дні пізніше',
    )
    expect(note({ dueAt: null })).toBe('Повернено')
  })

  it('puts the open loan on top as the current one, with its term and the friend’s page', () => {
    const view = toCopyHistoryView(
      [
        namedEntry({ loanId: 'past' }),
        namedEntry({
          loanId: 'open',
          status: 'HANDED_OVER',
          handedAt: '2026-10-30T12:00:00.000Z',
          returnedAt: null,
          dueAt: '2026-12-20',
        }),
      ],
      TODAY,
    )

    expect(view.rows[0]).toMatchObject({
      key: 'open',
      who: 'Марта Коваль',
      href: '/u/marta',
      period: 'з 30.10.2026 · до 20.12.2026',
      note: 'Читає зараз',
      tone: 'now',
    })
    expect(view.current).toEqual({
      loanId: 'open',
      guest: false,
      status: 'HANDED_OVER',
      dueAt: '2026-12-20',
      isOverdue: false,
    })
  })

  it('counts an overdue loan’s days from its term to today', () => {
    const view = toCopyHistoryView(
      [
        namedEntry({
          status: 'HANDED_OVER',
          returnedAt: null,
          dueAt: '2026-11-27',
          isOverdue: true,
        }),
      ],
      TODAY,
    )

    expect(view.rows[0]).toMatchObject({ note: 'Прострочено на 5 днів', tone: 'over' })
  })

  it('shows a guest without a name or a link: the owner sees no account behind them', () => {
    const guest = anonymousHistoryEntrySchema.parse({
      names: false,
      status: 'RETURNED',
      isOverdue: false,
      origin: 'RECORDED_GUEST',
      guestEvidence: 'OWNER_STATEMENT',
      requestedAt: null,
      respondedAt: null,
      handedAt: '2026-03-01T10:00:00.000Z',
      returnedAt: '2026-03-20T10:00:00.000Z',
      dueAt: null,
    })

    expect(toCopyHistoryView([guest], TODAY).rows[0]).toMatchObject({
      who: 'Гість',
      href: null,
      person: null,
    })
  })

  it('marks a guest’s open loan as the guest’s, with no id to open it by', () => {
    const awaiting = anonymousHistoryEntrySchema.parse({
      names: false,
      status: 'HANDED_OVER',
      isOverdue: false,
      origin: 'RECORDED_GUEST',
      guestEvidence: 'AWAITING_GUEST',
      requestedAt: null,
      respondedAt: null,
      handedAt: '2026-11-30T10:00:00.000Z',
      returnedAt: null,
      dueAt: null,
    })

    expect(toCopyHistoryView([awaiting], TODAY).current).toEqual({
      loanId: null,
      guest: true,
      status: 'HANDED_OVER',
      dueAt: null,
      isOverdue: false,
    })
  })

  it('says nobody has had the book when nothing was ever handed over', () => {
    const view = toCopyHistoryView([], TODAY)

    expect(view).toEqual({ rows: [], countLabel: 'Ще не позичали', current: undefined })
  })
})
