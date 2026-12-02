import type { OwnCopy } from '@bookswap/shared'
import { MARTA, ownBookFixture } from '../own-book.test-helpers'
import type { CurrentLoan } from './copy-history-view'
import { GUEST_LOANS_HREF, toCopyPanel } from './copy-panel'

const TODAY = '2026-12-02'

function panel(
  copy: Partial<OwnCopy> = {},
  { current, guestLoans = false }: { current?: CurrentLoan; guestLoans?: boolean } = {},
) {
  return toCopyPanel({ copy: ownBookFixture(copy).copy, current, guestLoans, today: TODAY })
}

const out = { status: 'LENT_OUT', isHome: false, holder: MARTA } as const

const handedOver = (overrides: Partial<CurrentLoan> = {}): CurrentLoan => ({
  loanId: 'loan-1',
  guest: false,
  status: 'HANDED_OVER',
  dueAt: null,
  isOverdue: false,
  ...overrides,
})

describe('toCopyPanel', () => {
  it('a free book at home: says who sees it and offers to record a handover', () => {
    expect(panel()).toEqual({
      tone: 'hold',
      badge: 'Вдома',
      title: 'Книжка вдома',
      text: 'Друзі бачать її у вашій бібліотеці й можуть попросити почитати.',
      actions: [{ kind: 'record', label: 'Записати передачу', primary: true }],
    })
    expect(panel({ visibility: 'PRIVATE' }).text).toBe(
      'Книжку бачите лише ви: друзі її не бачать і не можуть попросити.',
    )
  })

  it('lends to a guest only behind the server’s guest-loans flag', () => {
    expect(panel({}, { guestLoans: true }).actions).toEqual([
      { kind: 'record', label: 'Записати передачу', primary: false },
      { kind: 'guest', label: 'Позичити гостю', primary: true },
    ])
  })

  it('a book the owner does not lend for now: no handover, the switch says the rest', () => {
    expect(panel({ status: 'UNAVAILABLE' })).toMatchObject({
      tone: 'done',
      badge: 'Тимчасово не даю',
      actions: [],
    })
  })

  it('requests waiting: leads to the owner’s requests', () => {
    expect(panel({ pendingRequestCount: 2 })).toMatchObject({
      tone: 'wait',
      badge: 'Є запит',
      title: 'Нових запитів: 2',
      actions: [
        {
          kind: 'link',
          label: 'Відповісти на запит',
          href: '/loans?role=owner',
          primary: true,
        },
      ],
    })
    expect(panel({ pendingRequestCount: 1 }).title).toBe('Новий запит')
  })

  it('promised to a friend: names them and opens the loan', () => {
    expect(
      panel({
        status: 'RESERVED',
        activeLoan: { id: 'loan-7', status: 'APPROVED', counterpart: MARTA },
      }),
    ).toMatchObject({
      tone: 'agreed',
      badge: 'Домовлено',
      title: 'Домовлено з: Марта Коваль',
      actions: [{ kind: 'link', href: '/loans?loanId=loan-7&role=owner' }],
    })
  })

  it('with a friend: who reads it and how many days are left', () => {
    const result = panel(
      { ...out, activeLoan: { id: 'loan-1', status: 'HANDED_OVER', counterpart: MARTA } },
      { current: handedOver({ dueAt: '2026-12-10' }) },
    )

    expect(result).toMatchObject({
      tone: 'agreed',
      badge: 'У друга',
      title: 'Читає: Марта Коваль',
      text: 'Повернути до 10.12.2026 — залишилось 8 днів.',
      actions: [{ kind: 'link', label: 'Відкрити позику', primary: false }],
    })
  })

  it('with a friend and no term: says so once the history has answered, and nothing before', () => {
    expect(panel(out, { current: handedOver() }).text).toBe('Термін повернення не вказано.')
    expect(panel(out).text).toBeNull()
  })

  it('overdue: counts the days past the term', () => {
    expect(
      panel(out, { current: handedOver({ dueAt: '2026-11-27', isOverdue: true }) }),
    ).toMatchObject({
      tone: 'over',
      badge: 'Прострочено',
      title: 'Прострочено на 5 днів',
      text: 'Читає: Марта Коваль. Термін повернення минув 27.11.2026.',
    })
  })

  it('away with nobody named (a guest): does not invent a reader', () => {
    expect(panel({ status: 'LENT_OUT', isHome: false, holder: null })).toMatchObject({
      badge: 'Не вдома',
      title: 'Книжка не вдома',
      actions: [],
    })
  })

  describe('the way to the loan the book is away on', () => {
    const guestOut = { status: 'LENT_OUT', isHome: false, holder: null, activeLoan: null } as const
    const guestLoan = handedOver({ loanId: null, guest: true })

    it('a friend’s loan opens by its id, guest loans on or off', () => {
      for (const guestLoans of [false, true]) {
        expect(panel(out, { current: handedOver(), guestLoans }).actions).toEqual([
          {
            kind: 'link',
            label: 'Відкрити позику',
            href: '/loans?loanId=loan-1&role=owner',
            primary: false,
          },
        ])
      }
    })

    it('a guest’s loan, which has no id, leads to the guest loans', () => {
      expect(panel(guestOut, { current: guestLoan, guestLoans: true }).actions).toEqual([
        { kind: 'link', label: 'Гостьові позики', href: GUEST_LOANS_HREF, primary: false },
      ])
      expect(GUEST_LOANS_HREF).toBe('/loans/guest')
    })

    it('a guest’s overdue loan leads there too', () => {
      expect(
        panel(guestOut, {
          current: { ...guestLoan, dueAt: '2026-11-27', isOverdue: true },
          guestLoans: true,
        }).actions,
      ).toEqual([
        { kind: 'link', label: 'Гостьові позики', href: GUEST_LOANS_HREF, primary: false },
      ])
    })

    it('offers no guest link while guest loans are off', () => {
      expect(panel(guestOut, { current: guestLoan, guestLoans: false }).actions).toEqual([])
    })

    it('reads nothing into a missing id while the history loads', () => {
      expect(panel(guestOut, { current: undefined, guestLoans: true }).actions).toEqual([])
    })

    it('does not take a loan without an id for a guest’s unless the history says so', () => {
      expect(
        panel(guestOut, { current: handedOver({ loanId: null }), guestLoans: true }).actions,
      ).toEqual([])
    })
  })
})
