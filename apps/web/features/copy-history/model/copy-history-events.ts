import type { HistoryEntry, LoanStatus } from '@bookswap/shared'
import { GUEST_EVIDENCE_LABELS, LOAN_STATUS_LABELS } from '@/app/lib/labels'
import { daysBetween, formatShortDay, localDay, pluralDays, pluralWord } from './calendar'

/** «Усі події» or «Позики» — the actual handovers alone. */
export type HistoryFilter = 'all' | 'loans'

/**
 * The chips, in the canvas's order. Its third, «Зміни примірника», is not here: changes of the copy
 * itself are in no answer the page reads — the history is the copy's loans (§6.6).
 */
export const HISTORY_FILTER_LABELS: Readonly<Record<HistoryFilter, string>> = {
  all: 'Усі події',
  loans: 'Позики',
}

/** The canvas's icon in its colour: the result of the event, not its status word. */
export type EventMarker =
  'current' | 'overdue' | 'returned' | 'late' | 'lost' | 'waiting' | 'closed' | 'guest'

export type NoteTone = 'muted' | 'current' | 'late' | 'danger'

export interface HistoryEvent {
  key: string
  marker: EventMarker
  title: string
  dates: string
  /** `''` when there is nothing to add under the title. */
  note: string
  noteTone: NoteTone
  /** The loan's page: only for a side of that loan, and only when the answer names the loan. */
  href: string | null
}

export interface HistoryYear {
  key: string
  label: string
  events: HistoryEvent[]
}

export interface TimelineContext {
  /** The reader's today, `YYYY-MM-DD`: what is left of a loan and how late it is. */
  today: string
  viewerId: string
}

/**
 * An actual handover: the book changed hands — `HANDED_OVER`, `RETURNED` or `LOST` with the day it
 * was handed over. The web's copy of the API's single definition (`ACTUAL_HANDOVER`,
 * `apps/api/src/history/actual-handover.ts`): a request, a refusal or a record nobody confirmed is
 * not a loan of the book, even when the owner wrote a handover day into it.
 */
const ACTUAL_HANDOVER_STATUSES: readonly LoanStatus[] = ['HANDED_OVER', 'RETURNED', 'LOST']

export function isActualHandover(entry: HistoryEntry): boolean {
  return entry.handedAt !== null && ACTUAL_HANDOVER_STATUSES.includes(entry.status)
}

/** Days with the reader, for a loan that has both its days; `null` otherwise. */
export function daysOut(entry: HistoryEntry): number | null {
  if (entry.handedAt === null || entry.returnedAt === null) return null

  return daysBetween(localDay(entry.handedAt), localDay(entry.returnedAt))
}

/** How many days after the agreed day the book came back: 0 or less is on time. */
export function daysLate(entry: HistoryEntry): number | null {
  if (entry.returnedAt === null || entry.dueAt === null) return null

  return daysBetween(entry.dueAt, localDay(entry.returnedAt))
}

/** What happened, without who: the marker, the headline and the line under it. */
interface Story {
  marker: EventMarker
  headline: string
  detail: string
  tone: NoteTone
  /** The book is with the reader now: «Читає: …» rather than «headline · name». */
  reading: boolean
}

type Settled = Omit<Story, 'reading'>

const closed = (headline: string, detail: string): Settled => ({
  marker: 'closed',
  headline,
  detail,
  tone: 'muted',
})

const waiting = (headline: string, detail: string): Settled => ({
  marker: 'waiting',
  headline,
  detail,
  tone: 'muted',
})

/** A request that never became a handover, by the status it ended in or waits in. */
const REQUEST_STORIES: Partial<Record<LoanStatus, Settled>> = {
  REQUESTED: waiting('Запит на позику', LOAN_STATUS_LABELS.REQUESTED),
  APPROVED: waiting('Домовлено про передачу', 'Книжку ще не передали'),
  REJECTED: closed('Запит відхилено', 'Книжку не передавали'),
  CANCELLED: closed('Запит скасовано', 'Книжку не передавали'),
}

/** A handover the owner wrote down, while the other side has not confirmed it (Stage 10). */
const RECORD_STORIES: Partial<Record<LoanStatus, Settled>> = {
  PENDING_CONFIRMATION: waiting('Записано передачу', 'Чекає підтвердження позичальника'),
  DECLINED: closed('Запис про передачу відхилено', 'Позичальник не підтвердив передачу'),
  CANCELLED: closed('Запис про передачу скасовано', ''),
}

function storyOf(entry: HistoryEntry, today: string): Story {
  if (isActualHandover(entry)) {
    return entry.status === 'HANDED_OVER' && entry.returnedAt === null
      ? readingStory(entry, today)
      : { ...endedStory(entry), reading: false }
  }

  const stories = entry.origin === 'REQUESTED' ? REQUEST_STORIES : RECORD_STORIES

  return {
    ...(stories[entry.status] ?? closed(LOAN_STATUS_LABELS[entry.status], '')),
    reading: false,
  }
}

function readingStory(entry: HistoryEntry, today: string): Story {
  if (entry.isOverdue) {
    const late = entry.dueAt === null ? 0 : daysBetween(entry.dueAt, today)
    const detail = late > 0 ? `Прострочено на ${pluralDays(late)}` : 'Прострочено'

    return { marker: 'overdue', headline: 'Читає', detail, tone: 'danger', reading: true }
  }

  return {
    marker: 'current',
    headline: 'Читає',
    detail: currentDetail(entry.dueAt, today),
    tone: 'current',
    reading: true,
  }
}

function currentDetail(dueAt: string | null, today: string): string {
  const left = dueAt === null ? null : daysBetween(today, dueAt)

  if (left === 0) return 'Поточна позика · строк сьогодні'
  if (left === null || left < 0) return 'Поточна позика'

  return `Поточна позика · ${pluralWord(left, ['залишився', 'залишилось', 'залишилось'])} ${pluralDays(left)}`
}

/** Returned or lost: how it ended, and for a return, how long the book was out. */
function endedStory(entry: HistoryEntry): Settled {
  if (entry.status === 'LOST') {
    return { marker: 'lost', headline: 'Втрачено', detail: 'Книжка не повернулася', tone: 'danger' }
  }

  const out = daysOut(entry)

  if (out === null)
    return { ...closed('Повернено', 'Дата повернення не збереглася'), marker: 'returned' }

  const late = daysLate(entry)
  const detail = pluralDays(out)

  if (late === null) return { marker: 'returned', headline: 'Повернено', detail, tone: 'muted' }

  return late > 0
    ? { marker: 'late', headline: `Повернено на ${pluralDays(late)} пізніше`, detail, tone: 'late' }
    : { marker: 'returned', headline: 'Повернено вчасно', detail, tone: 'muted' }
}

/**
 * Who had the book, as the answer allows: a name only where §9 sent one, and never a guest's — a
 * guest's loan is anonymous in this history, and nothing here fills that gap.
 */
type Who = { kind: 'named'; name: string } | { kind: 'anonymous' } | { kind: 'guest' }

function whoOf(entry: HistoryEntry): Who {
  if (entry.origin === 'RECORDED_GUEST') return { kind: 'guest' }

  return entry.names ? { kind: 'named', name: entry.borrower.displayName } : { kind: 'anonymous' }
}

function titleOf(story: Story, who: Who): string {
  if (who.kind === 'guest') return 'Гостьова позика'

  if (story.reading) return who.kind === 'named' ? `Читає: ${who.name}` : 'Зараз у когось'

  return who.kind === 'named' ? `${story.headline} · ${who.name}` : story.headline
}

/** A guest's loan says its outcome under the title, with where the handover's word comes from. */
function noteOf(story: Story, entry: HistoryEntry, who: Who): string {
  if (who.kind !== 'guest') return story.detail

  const source =
    entry.guestEvidence === null ? '' : `джерело: ${GUEST_EVIDENCE_LABELS[entry.guestEvidence]}`

  return [story.reading ? '' : story.headline, story.detail, source]
    .filter((part) => part !== '')
    .join(' · ')
}

/** `role` names the viewer's side, so «← Позичання» on the loan's page leads to their own list. */
function loanHrefOf(entry: HistoryEntry, viewerId: string): string | null {
  if (!entry.names) return null

  const loan = `/loans?loanId=${encodeURIComponent(entry.loanId)}`

  if (entry.owner.id === viewerId) return `${loan}&role=owner`
  if (entry.borrower.id === viewerId) return `${loan}&role=borrower`

  return null
}

/** «02.06.26 — 28.06.26», «з 30.10.26 · до 20.11.26», or the one day of a request. */
function datesOf(entry: HistoryEntry, day: string | null): string {
  if (entry.handedAt === null) return day === null ? 'дата невідома' : formatShortDay(day)

  const from = formatShortDay(localDay(entry.handedAt))

  if (entry.returnedAt !== null) return `${from} — ${formatShortDay(localDay(entry.returnedAt))}`

  return entry.dueAt === null ? `з ${from}` : `з ${from} · до ${formatShortDay(entry.dueAt)}`
}

/**
 * The day an event is filed under: the handover for a loan; for a request that never became one,
 * its answer or else the request itself. `requestedAt` counts only where there was a request — the
 * DB defaults it to now(), so a loan the owner recorded may carry one nobody sent.
 */
function dayOf(entry: HistoryEntry): string | null {
  const request = entry.origin === 'REQUESTED' ? entry.requestedAt : null
  const iso = entry.handedAt ?? entry.respondedAt ?? request

  return iso === null ? null : localDay(iso)
}

interface Placed {
  entry: HistoryEntry
  /** Its place in the answer, which the server orders by the request. */
  index: number
  day: string | null
}

/** Newest first; an event without a day goes last; the same day keeps the later request on top. */
function newestFirst(one: Placed, other: Placed): number {
  if (one.day !== other.day) {
    if (one.day === null) return 1
    if (other.day === null) return -1

    return other.day.localeCompare(one.day)
  }

  return other.index - one.index
}

function eventOf({ entry, index, day }: Placed, context: TimelineContext): HistoryEvent {
  const story = storyOf(entry, context.today)
  const who = whoOf(entry)

  return {
    // An anonymous entry has no `loanId` on purpose (§6.6): by it two slices of someone else's
    // history would glue into one person. So its key is its place in the answer.
    key: entry.names ? entry.loanId : `anon-${String(index)}`,
    marker: who.kind === 'guest' ? 'guest' : story.marker,
    title: titleOf(story, who),
    dates: datesOf(entry, day),
    note: noteOf(story, entry, who),
    noteTone: story.tone,
    href: loanHrefOf(entry, context.viewerId),
  }
}

const UNDATED = 'undated'

/** The events of the copy by year, newest first; those without a day at the end, under «Без дати». */
export function toHistoryYears(
  entries: readonly HistoryEntry[],
  context: TimelineContext,
  filter: HistoryFilter,
): HistoryYear[] {
  const placed = entries
    .map((entry, index) => ({ entry, index, day: dayOf(entry) }))
    .filter(({ entry }) => filter === 'all' || isActualHandover(entry))
    .sort(newestFirst)
  const years: HistoryYear[] = []

  for (const item of placed) {
    const key = item.day === null ? UNDATED : item.day.slice(0, 4)
    const last = years.at(-1)
    const year =
      last?.key === key ? last : { key, label: key === UNDATED ? 'Без дати' : key, events: [] }

    if (year !== last) years.push(year)
    year.events.push(eventOf(item, context))
  }

  return years
}
