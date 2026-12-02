import type { OwnCopy, Visibility } from '@bookswap/shared'
import { canRecordHandover } from '@/features/library/own-library/index'
import type { CurrentLoan } from './copy-history-view'
import { daysBetween, formatDay, pluralDays } from './day'

/** The canvas badge hues: «Вдома», «Є запит», «У друга», «Прострочено», neutral. */
export type PanelTone = 'hold' | 'wait' | 'agreed' | 'over' | 'done'

/**
 * What a button of the panel does. Loan actions (return, lost) are not here: they differ for a
 * request, a recorded loan and a guest, and live on the loan's own page, which the link opens.
 */
export type PanelAction =
  | { kind: 'link'; label: string; href: string; primary: boolean }
  | { kind: 'record' | 'guest'; label: string; primary: boolean }

export interface CopyPanel {
  tone: PanelTone
  /** The badge beside the title says the same state in a word. */
  badge: string
  title: string
  text: string | null
  actions: PanelAction[]
}

export interface CopyPanelInput {
  copy: OwnCopy
  /** From the copy's history; `undefined` while it loads, or when nothing is out. */
  current: CurrentLoan | undefined
  /** The server's `features.guestLoans` (Stage 10, 10f.3). */
  guestLoans: boolean
  today: string
}

/** The same address the shelf's menu uses for a copy's loan. */
export const ownerLoanHref = (loanId: string): string =>
  `/loans?loanId=${encodeURIComponent(loanId)}&role=owner`

const OWNER_REQUESTS_HREF = '/loans?role=owner'

/** Where the owner manages a guest's loan: the page has no id for it (D2). */
export const GUEST_LOANS_HREF = '/loans/guest'

const HOME_TEXT: Readonly<Record<Visibility, string>> = {
  PUBLIC: 'Її бачать усі, а попросити почитати можуть друзі.',
  FRIENDS: 'Друзі бачать її у вашій бібліотеці й можуть попросити почитати.',
  PRIVATE: 'Книжку бачите лише ви: друзі її не бачать і не можуть попросити.',
}

function openLoan(loanId: string | null | undefined): PanelAction[] {
  return loanId === null || loanId === undefined
    ? []
    : [{ kind: 'link', label: 'Відкрити позику', href: ownerLoanHref(loanId), primary: false }]
}

/**
 * The way to the loan the book is away on. A loan with an id opens itself; one without is a guest's only
 * when the history says so: a missing id while the history loads (`current` undefined) means nothing.
 */
function awayLoanActions({ copy, current, guestLoans }: CopyPanelInput): PanelAction[] {
  const loanId = copy.activeLoan?.id ?? current?.loanId

  if (loanId !== null && loanId !== undefined) return openLoan(loanId)

  return current?.guest === true && guestLoans
    ? [{ kind: 'link', label: 'Гостьові позики', href: GUEST_LOANS_HREF, primary: false }]
    : []
}

/** The book is away: who has it, until when, and whether that day has passed. */
function awayPanel(input: CopyPanelInput): CopyPanel {
  const { copy, current, today } = input
  const who = copy.holder?.displayName ?? copy.activeLoan?.counterpart.displayName ?? null
  const actions = awayLoanActions(input)

  if (current?.status === 'LOST') {
    return {
      tone: 'over',
      badge: 'Втрачено',
      title: 'Книжку позначено втраченою',
      text: who === null ? null : `Остання була в: ${who}.`,
      actions,
    }
  }

  const due = current?.dueAt ?? null

  if (current?.isOverdue === true && due !== null) {
    const reader = who === null ? '' : `Читає: ${who}. `

    return {
      tone: 'over',
      badge: 'Прострочено',
      title: `Прострочено на ${pluralDays(daysBetween(due, today))}`,
      text: `${reader}Термін повернення минув ${formatDay(due)}.`,
      actions,
    }
  }

  const left = due === null ? 0 : daysBetween(today, due)

  return {
    tone: 'agreed',
    badge: who === null ? 'Не вдома' : 'У друга',
    title: who === null ? 'Книжка не вдома' : `Читає: ${who}`,
    text:
      due !== null
        ? `Повернути до ${formatDay(due)} — ${left > 0 ? `залишилось ${pluralDays(left)}` : 'сьогодні'}.`
        : current === undefined
          ? null
          : 'Термін повернення не вказано.',
    actions,
  }
}

function homeActions({ copy, guestLoans }: CopyPanelInput): PanelAction[] {
  if (!canRecordHandover(copy)) return []

  const record: PanelAction = { kind: 'record', label: 'Записати передачу', primary: !guestLoans }

  return guestLoans ? [record, { kind: 'guest', label: 'Позичити гостю', primary: true }] : [record]
}

/**
 * The block under the title: the copy's state now and the one step it asks for. One function decides
 * it, so the badge beside the title and the panel never disagree.
 */
export function toCopyPanel(input: CopyPanelInput): CopyPanel {
  const { copy } = input
  const name = copy.activeLoan?.counterpart.displayName ?? ''

  if (copy.activeLoan?.status === 'APPROVED') {
    return {
      tone: 'agreed',
      badge: 'Домовлено',
      title: `Домовлено з: ${name}`,
      text: 'Книжку ще не передано.',
      actions: openLoan(copy.activeLoan.id),
    }
  }

  if (copy.activeLoan?.status === 'PENDING_CONFIRMATION') {
    return {
      tone: 'wait',
      badge: 'Чекає підтвердження',
      title: `Передачу записано: ${name}`,
      text: 'Чекаємо, поки отримання підтвердять.',
      actions: openLoan(copy.activeLoan.id),
    }
  }

  if (!copy.isHome) return awayPanel(input)

  if (copy.status === 'UNAVAILABLE') {
    return {
      tone: 'done',
      badge: 'Тимчасово не даю',
      title: 'Книжка вдома',
      text:
        copy.visibility === 'PRIVATE'
          ? HOME_TEXT.PRIVATE
          : 'Ви тимчасово її не даєте: друзі бачать книжку, але попросити не можуть.',
      actions: [],
    }
  }

  if (copy.pendingRequestCount > 0) {
    return {
      tone: 'wait',
      badge: 'Є запит',
      title:
        copy.pendingRequestCount === 1
          ? 'Новий запит'
          : `Нових запитів: ${String(copy.pendingRequestCount)}`,
      text: 'Поки ви не відповіли, книжка вважається вільною.',
      actions: [
        { kind: 'link', label: 'Відповісти на запит', href: OWNER_REQUESTS_HREF, primary: true },
      ],
    }
  }

  return {
    tone: 'hold',
    badge: 'Вдома',
    title: 'Книжка вдома',
    text: HOME_TEXT[copy.visibility],
    actions: homeActions(input),
  }
}
