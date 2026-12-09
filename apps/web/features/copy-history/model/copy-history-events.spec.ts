import type { HistoryEntry } from '@bookswap/shared'
import {
  anonymousEntry,
  guestEntry,
  namedEntry,
  OWNER,
  TARAS,
  VIRA,
} from '../copy-history.test-helpers'
import { toHistoryYears, type HistoryEvent, type TimelineContext } from './copy-history-events'

const OWNER_VIEW: TimelineContext = { today: '2026-11-12', viewerId: OWNER.id }

const returnedOnTime = namedEntry()
const current = namedEntry({
  loanId: 'loan-current',
  borrower: TARAS,
  status: 'HANDED_OVER',
  requestedAt: '2026-10-28T09:00:00.000Z',
  respondedAt: '2026-10-29T09:00:00.000Z',
  handedAt: '2026-10-30T12:00:00.000Z',
  returnedAt: null,
  dueAt: '2026-11-20',
})
const rejected = namedEntry({
  loanId: 'loan-rejected',
  status: 'REJECTED',
  requestedAt: '2026-10-10T09:00:00.000Z',
  respondedAt: '2026-10-12T09:00:00.000Z',
  handedAt: null,
  returnedAt: null,
  dueAt: null,
})
const returnedLate = namedEntry({
  loanId: 'loan-late',
  borrower: TARAS,
  requestedAt: '2026-01-08T09:00:00.000Z',
  handedAt: '2026-01-10T12:00:00.000Z',
  returnedAt: '2026-02-08T12:00:00.000Z',
  dueAt: '2026-02-05',
})
const guest = guestEntry()

function events(entries: HistoryEntry[], context = OWNER_VIEW): HistoryEvent[] {
  return toHistoryYears(entries, context, 'all').flatMap((year) => year.events)
}

function only(entry: HistoryEntry, context = OWNER_VIEW): HistoryEvent {
  const [event] = events([entry], context)

  if (event === undefined) throw new Error('Подію не побудовано')

  return event
}

describe('toHistoryYears: порядок і дати', () => {
  it('групує за роками, новіші зверху — і роки, і події в році', () => {
    // The server orders by the request; the page orders by the day of the event.
    const years = toHistoryYears(
      [guest, returnedLate, returnedOnTime, rejected, current],
      OWNER_VIEW,
      'all',
    )

    expect(years.map((year) => year.label)).toEqual(['2026', '2025'])
    expect(years[0]?.events.map((event) => event.key)).toEqual([
      'loan-current',
      'loan-rejected',
      'loan-1',
      'loan-late',
    ])
  })

  it('позика — за днем передачі, запит без передачі — за відповіддю, а без неї — за запитом', () => {
    const cancelled = namedEntry({
      loanId: 'loan-cancelled',
      status: 'CANCELLED',
      requestedAt: '2025-12-01T09:00:00.000Z',
      respondedAt: null,
      handedAt: null,
      returnedAt: null,
      dueAt: null,
    })

    expect(only(returnedOnTime).dates).toBe('02.06.26 — 28.06.26')
    expect(only(rejected).dates).toBe('12.10.26')
    expect(only(cancelled).dates).toBe('01.12.25')
    expect(toHistoryYears([cancelled], OWNER_VIEW, 'all')[0]?.label).toBe('2025')
  })

  it('подія без жодної дати — у кінці, під «Без дати»; дата запису без запиту не вигадується', () => {
    // A recorded loan may carry `requestedAt` from the DB default: nobody sent that request.
    const undated = anonymousEntry({
      origin: 'RECORDED_EXISTING',
      status: 'CANCELLED',
      requestedAt: '2026-11-01T09:00:00.000Z',
      respondedAt: null,
      handedAt: null,
      returnedAt: null,
      dueAt: null,
    })
    const years = toHistoryYears([undated, returnedOnTime], OWNER_VIEW, 'all')

    expect(years.map((year) => year.label)).toEqual(['2026', 'Без дати'])
    expect(years[1]?.events[0]?.dates).toBe('дата невідома')
  })
})

describe('toHistoryYears: що сталося', () => {
  it('поточна позика: хто читає, з якого дня, до якого, скільки лишилось', () => {
    expect(only(current)).toMatchObject({
      marker: 'current',
      title: 'Читає: Тарас Литвин',
      dates: 'з 30.10.26 · до 20.11.26',
      note: 'Поточна позика · залишилось 8 днів',
      noteTone: 'current',
    })
  })

  it('прострочена позика каже, на скільки', () => {
    const overdue = { ...current, isOverdue: true, dueAt: '2026-11-01' }

    expect(only(overdue)).toMatchObject({
      marker: 'overdue',
      title: 'Читає: Тарас Литвин',
      note: 'Прострочено на 11 днів',
      noteTone: 'danger',
    })
  })

  it('завершена вчасно й із запізненням — разом зі строком у читача', () => {
    expect(only(returnedOnTime)).toMatchObject({
      marker: 'returned',
      title: 'Повернено вчасно · Віра Мельник',
      note: '26 днів',
    })
    expect(only(returnedLate)).toMatchObject({
      marker: 'late',
      title: 'Повернено на 3 дні пізніше · Тарас Литвин',
      note: '29 днів',
      noteTone: 'late',
    })
  })

  it('без строку повернення «вчасно» не стверджується', () => {
    expect(only(namedEntry({ dueAt: null })).title).toBe('Повернено · Віра Мельник')
  })

  it('відхилені й скасовані запити лишаються в історії', () => {
    const cancelled = { ...rejected, status: 'CANCELLED' as const }

    expect(only(rejected)).toMatchObject({
      marker: 'closed',
      title: 'Запит відхилено · Віра Мельник',
      note: 'Книжку не передавали',
    })
    expect(only(cancelled).title).toBe('Запит скасовано · Віра Мельник')
  })

  it('втрачена книжка', () => {
    const lost = namedEntry({ status: 'LOST', returnedAt: null })

    expect(only(lost)).toMatchObject({
      marker: 'lost',
      title: 'Втрачено · Віра Мельник',
      dates: 'з 02.06.26 · до 30.06.26',
    })
  })

  it('гостьова позика: без імені, із результатом і джерелом підтвердження', () => {
    expect(only(guest)).toMatchObject({
      marker: 'guest',
      title: 'Гостьова позика',
      dates: '01.09.25 — 20.09.25',
      note: 'Повернено вчасно · 19 днів · джерело: підтверджено гостем',
      href: null,
    })
  })

  it('гостьова позика зараз: строк і джерело, все одно без імені', () => {
    const lent = guestEntry({
      status: 'HANDED_OVER',
      guestEvidence: 'OWNER_STATEMENT',
      handedAt: '2026-11-01T10:00:00.000Z',
      returnedAt: null,
      dueAt: '2026-11-20',
    })

    expect(only(lent)).toMatchObject({
      title: 'Гостьова позика',
      note: 'Поточна позика · залишилось 8 днів · джерело: зі слів власника',
    })
  })

  it('анонімний запис — без імені й без посилання', () => {
    const reading = anonymousEntry({
      status: 'HANDED_OVER',
      handedAt: '2026-10-30T12:00:00.000Z',
      returnedAt: null,
      dueAt: '2026-11-20',
    })

    expect(only(reading)).toMatchObject({ title: 'Зараз у когось', href: null })
    expect(only(anonymousEntry())).toMatchObject({ title: 'Повернено вчасно', href: null })
  })

  it('запис власника, який не підтвердили, — не позика, але в історії лишається', () => {
    const pending = namedEntry({
      origin: 'RECORDED_EXISTING',
      status: 'PENDING_CONFIRMATION',
      requestedAt: null,
      respondedAt: null,
      returnedAt: null,
    })

    expect(only(pending)).toMatchObject({
      marker: 'waiting',
      title: 'Записано передачу · Віра Мельник',
      note: 'Чекає підтвердження позичальника',
    })
  })
})

describe('toHistoryYears: посилання на позику', () => {
  it('власнику — на його бік позики', () => {
    expect(only(returnedOnTime).href).toBe('/loans?loanId=loan-1&role=owner')
  })

  it('позичальнику — на свій бік', () => {
    expect(only(returnedOnTime, { ...OWNER_VIEW, viewerId: VIRA.id }).href).toBe(
      '/loans?loanId=loan-1&role=borrower',
    )
  })

  it('другу, який бачить імена, але не бере участі, — без посилання', () => {
    expect(only(returnedOnTime, { ...OWNER_VIEW, viewerId: 'friend-3' }).href).toBeNull()
  })
})

describe('toHistoryYears: фільтр «Позики»', () => {
  it('показує лише фактичні передачі — і гостьові теж', () => {
    const lost = namedEntry({
      loanId: 'loan-lost',
      status: 'LOST',
      handedAt: '2026-08-01T12:00:00.000Z',
      returnedAt: null,
    })
    const pending = namedEntry({
      loanId: 'loan-pending',
      origin: 'RECORDED_EXISTING',
      status: 'PENDING_CONFIRMATION',
      returnedAt: null,
    })
    const years = toHistoryYears(
      [rejected, pending, lost, current, guest, returnedOnTime],
      OWNER_VIEW,
      'loans',
    )

    expect(years.flatMap((year) => year.events.map((event) => event.title))).toEqual([
      'Читає: Тарас Литвин',
      'Втрачено · Віра Мельник',
      'Повернено вчасно · Віра Мельник',
      'Гостьова позика',
    ])
  })

  it('анонімні записи розрізняються місцем у відповіді, а не id позики', () => {
    const keys = events([anonymousEntry(), anonymousEntry()]).map((event) => event.key)

    expect(new Set(keys).size).toBe(2)
  })
})
