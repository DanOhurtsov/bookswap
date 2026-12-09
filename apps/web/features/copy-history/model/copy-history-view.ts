import type { CopyHistoryResponse, HistoryEntry } from '@bookswap/shared'
import type { CopyOwnership } from '@/features/library/own-book/index.client'
import { pluralWord } from './calendar'
import {
  daysLate,
  daysOut,
  HISTORY_FILTER_LABELS,
  isActualHandover,
  toHistoryYears,
  type HistoryFilter,
  type HistoryYear,
  type TimelineContext,
} from './copy-history-events'
import { toCopyHistoryHead, type CopyHistoryHead } from './copy-history-head'

export interface HistoryStat {
  key: 'loans' | 'days' | 'on-time'
  value: string
  label: string
  /** What the number was counted over, where the label alone does not say it. */
  basis: string | null
}

export interface CopyHistoryView {
  head: CopyHistoryHead
  /** Over the whole history, whatever the filter shows. */
  stats: HistoryStat[]
  years: HistoryYear[]
  /** The answer has no events at all. */
  isEmpty: boolean
  /** There are events, and the filter shows none of them. */
  isFilteredOut: boolean
  /** «Позики: 2 події» — said aloud when the filter changes what is shown. */
  shownLabel: string
}

export interface CopyHistoryViewInput extends TimelineContext {
  ownership: CopyOwnership
  filter: HistoryFilter
}

/** Canvas «Історія примірника»: everything the page draws, from the answer and the reader's choices. */
export function toCopyHistoryView(
  { copy, entries }: CopyHistoryResponse,
  { ownership, filter, today, viewerId }: CopyHistoryViewInput,
): CopyHistoryView {
  const years = toHistoryYears(entries, { today, viewerId }, filter)
  const shown = years.reduce((count, year) => count + year.events.length, 0)

  return {
    head: toCopyHistoryHead(copy, ownership),
    stats: summarizeCopyHistory(entries),
    years,
    isEmpty: entries.length === 0,
    isFilteredOut: entries.length > 0 && years.length === 0,
    shownLabel: `${HISTORY_FILTER_LABELS[filter]}: ${String(shown)} ${pluralWord(shown, ['подія', 'події', 'подій'])}`,
  }
}

export interface HistoryFailure {
  title: string
  /** What to do about it, where there is something to say. */
  text: string | null
  /** The server's own words help with a refusal or a broken connection, not with «not found». */
  showsMessage: boolean
  /** 403 and 404 are answers: asking again would get the same one. */
  canRetry: boolean
}

/**
 * Why the history did not come. 404 covers both «no such copy» and «not visible to you» on purpose
 * (the API does not confirm that a hidden copy exists), so the page does not tell them apart either.
 */
export function toHistoryFailure(httpStatus: number | undefined): HistoryFailure {
  if (httpStatus === 403) {
    return { title: 'Історія недоступна', text: null, showsMessage: true, canRetry: false }
  }

  if (httpStatus === 404) {
    return {
      title: 'Примірника не знайдено',
      text: 'Посилання застаріло, або цей примірник вам недоступний.',
      showsMessage: false,
      canRetry: false,
    }
  }

  return {
    title: 'Не вдалося завантажити історію',
    text: 'Перевірте з’єднання і спробуйте ще раз.',
    showsMessage: true,
    canRetry: true,
  }
}

const NO_VALUE = '—'

/**
 * The canvas's three numbers, each over what it can honestly count: the loans in which the book
 * changed hands; the days out of the finished ones, which have both days; and on-time returns among
 * the returns that had an agreed day. A count with nothing under it is «—», not 0 or 100 %.
 */
export function summarizeCopyHistory(entries: readonly HistoryEntry[]): HistoryStat[] {
  const handed = entries.filter(isActualHandover)
  const finished = handed.flatMap((entry) => {
    const days = daysOut(entry)

    return days === null ? [] : [days]
  })
  const lateness = handed.flatMap((entry) => {
    const late = daysLate(entry)

    return late === null ? [] : [late]
  })

  return [loansStat(handed.length), daysStat(finished), onTimeStat(lateness)]
}

function loansStat(count: number): HistoryStat {
  return {
    key: 'loans',
    value: String(count),
    label: `${pluralWord(count, ['позика', 'позики', 'позик'])} з передачею книжки`,
    basis: null,
  }
}

function daysStat(finished: readonly number[]): HistoryStat {
  if (finished.length === 0) {
    return {
      key: 'days',
      value: NO_VALUE,
      label: 'днів у читачів',
      basis: 'завершених позик ще немає',
    }
  }

  const total = finished.reduce((sum, days) => sum + days, 0)
  const loans = pluralWord(finished.length, [
    'завершеною позикою',
    'завершеними позиками',
    'завершеними позиками',
  ])

  return {
    key: 'days',
    value: String(total),
    label: `${pluralWord(total, ['день', 'дні', 'днів'])} у читачів`,
    basis: `за ${String(finished.length)} ${loans}`,
  }
}

function onTimeStat(lateness: readonly number[]): HistoryStat {
  if (lateness.length === 0) {
    return {
      key: 'on-time',
      value: NO_VALUE,
      label: 'повернено вчасно',
      basis: 'повернень зі строком ще немає',
    }
  }

  const onTime = lateness.filter((late) => late <= 0).length

  return {
    key: 'on-time',
    value: `${String(onTime)} з ${String(lateness.length)}`,
    label: 'повернено вчасно',
    basis: 'серед повернень зі строком',
  }
}
