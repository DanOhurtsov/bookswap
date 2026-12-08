import type { HistoryEntry } from '@bookswap/shared'
import { guestEntry, historyResponse, namedEntry, OWNER, TARAS } from '../copy-history.test-helpers'
import { summarizeCopyHistory, toCopyHistoryView, toHistoryFailure } from './copy-history-view'

const CONTEXT = { today: '2026-11-12', viewerId: OWNER.id, ownership: 'own' } as const

const onTime = namedEntry() // 26 days, due 30.06, back 28.06
const late = namedEntry({
  loanId: 'loan-late',
  borrower: TARAS,
  handedAt: '2026-01-10T12:00:00.000Z',
  returnedAt: '2026-02-08T12:00:00.000Z',
  dueAt: '2026-02-05',
}) // 29 days, 3 late
const guestReturned = guestEntry() // 19 days, on time
const noDue = namedEntry({ loanId: 'loan-no-due', dueAt: null }) // 26 days, no agreed day
const current = namedEntry({
  loanId: 'loan-current',
  status: 'HANDED_OVER',
  handedAt: '2026-10-30T12:00:00.000Z',
  returnedAt: null,
  dueAt: '2026-11-20',
})
const rejected = namedEntry({
  loanId: 'loan-rejected',
  status: 'REJECTED',
  handedAt: null,
  returnedAt: null,
  dueAt: null,
})
const pendingRecord = namedEntry({
  loanId: 'loan-record',
  origin: 'RECORDED_EXISTING',
  status: 'PENDING_CONFIRMATION',
  returnedAt: null,
})

const ALL: HistoryEntry[] = [onTime, late, guestReturned, noDue, current, rejected, pendingRecord]

const stat = (entries: HistoryEntry[], key: string) =>
  summarizeCopyHistory(entries).find((candidate) => candidate.key === key)

describe('summarizeCopyHistory', () => {
  it('позики — лише записи з фактичною передачею', () => {
    expect(stat(ALL, 'loans')).toEqual({
      key: 'loans',
      value: '5',
      label: 'позик з передачею книжки',
      basis: null,
    })
  })

  it('дні — лише за завершеними позиками з обома датами, поточна не рахується', () => {
    expect(stat(ALL, 'days')).toEqual({
      key: 'days',
      value: String(26 + 29 + 19 + 26),
      label: 'днів у читачів',
      basis: 'за 4 завершеними позиками',
    })
  })

  it('«вчасно» — серед повернень, для яких відомий строк', () => {
    expect(stat(ALL, 'on-time')).toEqual({
      key: 'on-time',
      value: '2 з 3',
      label: 'повернено вчасно',
      basis: 'серед повернень зі строком',
    })
  })

  it('без даних — нуль позик і прочерки, а не вигадані нулі чи 100 %', () => {
    expect(summarizeCopyHistory([rejected, pendingRecord])).toEqual([
      { key: 'loans', value: '0', label: 'позик з передачею книжки', basis: null },
      {
        key: 'days',
        value: '—',
        label: 'днів у читачів',
        basis: 'завершених позик ще немає',
      },
      {
        key: 'on-time',
        value: '—',
        label: 'повернено вчасно',
        basis: 'повернень зі строком ще немає',
      },
    ])
  })

  it('однина: одна позика, один день, одна завершена', () => {
    const oneDay = namedEntry({ returnedAt: '2026-06-03T12:00:00.000Z' })

    expect(stat([oneDay], 'loans')?.label).toBe('позика з передачею книжки')
    expect(stat([oneDay], 'days')).toMatchObject({
      value: '1',
      label: 'день у читачів',
      basis: 'за 1 завершеною позикою',
    })
  })
})

describe('toCopyHistoryView', () => {
  it('підсумок не залежить від фільтра', () => {
    const response = historyResponse(ALL)

    expect(toCopyHistoryView(response, { ...CONTEXT, filter: 'loans' }).stats).toEqual(
      toCopyHistoryView(response, { ...CONTEXT, filter: 'all' }).stats,
    )
  })

  it('порожня історія — порожній стан, без жодної вигаданої події', () => {
    const view = toCopyHistoryView(historyResponse(), { ...CONTEXT, filter: 'all' })

    expect(view.isEmpty).toBe(true)
    expect(view.years).toEqual([])
    expect(view.isFilteredOut).toBe(false)
  })

  it('події є, але фільтр «Позики» не показує жодної', () => {
    const view = toCopyHistoryView(historyResponse([rejected]), { ...CONTEXT, filter: 'loans' })

    expect(view.isEmpty).toBe(false)
    expect(view.isFilteredOut).toBe(true)
  })
})

describe('toCopyHistoryView: що сказати вголос про фільтр', () => {
  it('називає фільтр і кількість показаних подій', () => {
    const response = historyResponse([onTime, rejected, pendingRecord])

    expect(toCopyHistoryView(response, { ...CONTEXT, filter: 'all' }).shownLabel).toBe(
      'Усі події: 3 події',
    )
    expect(toCopyHistoryView(response, { ...CONTEXT, filter: 'loans' }).shownLabel).toBe(
      'Позики: 1 подія',
    )
  })
})

describe('toHistoryFailure', () => {
  it('403 — відмова сервера його словами, без повтору', () => {
    expect(toHistoryFailure(403)).toEqual({
      title: 'Історія недоступна',
      text: null,
      showsMessage: true,
      canRetry: false,
    })
  })

  it('404 — «не знайдено» і для неіснуючого, і для невидимого примірника, без повтору', () => {
    expect(toHistoryFailure(404)).toMatchObject({
      title: 'Примірника не знайдено',
      showsMessage: false,
      canRetry: false,
    })
  })

  it('будь-що інше, зокрема мережа без статусу, — можна спробувати ще раз', () => {
    expect(toHistoryFailure(undefined)).toMatchObject({
      title: 'Не вдалося завантажити історію',
      canRetry: true,
    })
    expect(toHistoryFailure(500).canRetry).toBe(true)
  })
})
