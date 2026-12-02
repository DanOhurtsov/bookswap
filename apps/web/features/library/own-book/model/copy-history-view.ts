import type { HistoryEntry, LoanStatus, PublicUser } from '@bookswap/shared'
import { LOAN_STATUS_LABELS } from '@/app/lib/labels'
import { personHref } from '@/app/lib/person-href'
import { daysBetween, formatDay, localDay, plural, pluralDays } from './day'

/** The loan the copy is on right now, as the history tells it: what the panel needs besides the copy. */
export interface CurrentLoan {
  /** Only a named entry has one: a guest's loan is not addressed from here. */
  loanId: string | null
  /** Lent to a guest (`RECORDED_GUEST`): managed among the guest loans, not by a loan id. */
  guest: boolean
  status: LoanStatus
  dueAt: string | null
  isOverdue: boolean
}

export type HistoryTone = 'now' | 'over' | 'past'

export interface HistoryRow {
  key: string
  /** `null` for a guest: the owner sees no account behind them (D2). */
  person: PublicUser | null
  who: string
  /** The friend's page; a guest has none. */
  href: string | null
  period: string
  note: string
  tone: HistoryTone
}

export interface CopyHistoryView {
  rows: HistoryRow[]
  /** «Позичали 3 рази»; «Ще не позичали» when nobody has had it. */
  countLabel: string
  current: CurrentLoan | undefined
}

/** A loan still out: handed over and not back, whatever it became since (lost, awaiting a reply). */
const OPEN_AFTER_HANDOVER: readonly LoanStatus[] = ['HANDED_OVER', 'PENDING_CONFIRMATION', 'LOST']

type HandedEntry = HistoryEntry & { handedAt: string }

/** Only loans in which the book changed hands: a request nobody acted on did not lend it. */
function handedOver(entries: HistoryEntry[]): HandedEntry[] {
  return entries
    .filter((entry): entry is HandedEntry => entry.handedAt !== null)
    .sort((a, b) => b.handedAt.localeCompare(a.handedAt))
}

const isOpen = (entry: HistoryEntry): boolean =>
  entry.returnedAt === null && OPEN_AFTER_HANDOVER.includes(entry.status)

function periodOf(entry: HandedEntry): string {
  const from = formatDay(localDay(entry.handedAt))

  if (entry.returnedAt !== null) return `${from} — ${formatDay(localDay(entry.returnedAt))}`

  return entry.dueAt === null ? `з ${from}` : `з ${from} · до ${formatDay(entry.dueAt)}`
}

function noteOf(entry: HandedEntry, day: string): { note: string; tone: HistoryTone } {
  if (entry.status === 'LOST') return { note: LOAN_STATUS_LABELS.LOST, tone: 'over' }

  if (isOpen(entry)) {
    if (entry.isOverdue && entry.dueAt !== null) {
      return { note: `Прострочено на ${pluralDays(daysBetween(entry.dueAt, day))}`, tone: 'over' }
    }

    return entry.status === 'PENDING_CONFIRMATION'
      ? { note: 'Чекає підтвердження', tone: 'now' }
      : { note: 'Читає зараз', tone: 'now' }
  }

  if (entry.status !== 'RETURNED' || entry.returnedAt === null) {
    return { note: LOAN_STATUS_LABELS[entry.status], tone: 'past' }
  }

  if (entry.dueAt === null) return { note: 'Повернено', tone: 'past' }

  const late = daysBetween(entry.dueAt, localDay(entry.returnedAt))

  return late > 0
    ? { note: `Повернено на ${pluralDays(late)} пізніше`, tone: 'past' }
    : { note: 'Повернено вчасно', tone: 'past' }
}

function rowOf(entry: HandedEntry, index: number, day: string): HistoryRow {
  const person = entry.names ? entry.borrower : null

  return {
    key: entry.names ? entry.loanId : `guest-${String(index)}`,
    person,
    who: person === null ? 'Гість' : person.displayName,
    href: person === null ? null : personHref(person),
    period: periodOf(entry),
    ...noteOf(entry, day),
  }
}

/** The copy's loans as the page lists them: newest first, the open one on top. */
export function toCopyHistoryView(entries: HistoryEntry[], day: string): CopyHistoryView {
  const handed = handedOver(entries)
  const open = handed.find(isOpen)

  return {
    rows: handed.map((entry, index) => rowOf(entry, index, day)),
    countLabel:
      handed.length === 0
        ? 'Ще не позичали'
        : `Позичали ${plural(handed.length, ['раз', 'рази', 'разів'])}`,
    current:
      open === undefined
        ? undefined
        : {
            loanId: open.names ? open.loanId : null,
            guest: open.origin === 'RECORDED_GUEST',
            status: open.status,
            dueAt: open.dueAt,
            isOverdue: open.isOverdue,
          },
  }
}
