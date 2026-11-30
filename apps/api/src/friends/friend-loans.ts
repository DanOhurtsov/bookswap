import {
  FRIEND_LOAN_STATES,
  OPEN_LOAN_STATUS,
  type FriendLoanState,
  type FriendLoanSummary,
  type LoanRole,
  type OpenLoanStatus,
} from '@bookswap/shared'
import { isOverdue } from '../loans/loan.mapper'
import type { LoanStatus } from '../generated/prisma/enums'

/**
 * BS-154: one open loan between two people, from one side — what the friends list card and the
 * friend's profile say about it. Pure: rows in, summaries out.
 */

/** A loan row between the viewer and one other person, as the batch query selects it. */
export interface PairLoanRow {
  id: string
  ownerId: string
  borrowerId: string | null
  status: LoanStatus
  dueAt: Date | null
  copy: { edition: { work: { title: string } } }
}

/**
 * The state of an open loan by its status and the viewer's side — one table, as the loan transitions
 * are (CLAUDE.md), so a new status cannot slip past without a row here. Overdue is derived on top of
 * it (§5.2), not stored.
 */
const STATE_OF: Readonly<Record<OpenLoanStatus, Readonly<Record<LoanRole, FriendLoanState>>>> = {
  REQUESTED: { owner: 'REQUEST', borrower: 'REQUEST' },
  // The owner said yes; now the borrower confirms that the book reached them («отримав», §5.2).
  APPROVED: { owner: 'REQUEST', borrower: 'CONFIRM' },
  // Stage 10: the owner recorded a loan that already happened; the borrower confirms or declines it.
  PENDING_CONFIRMATION: { owner: 'LENDING', borrower: 'CONFIRM' },
  HANDED_OVER: { owner: 'LENDING', borrower: 'BORROWING' },
}

const OPEN_STATUSES: ReadonlySet<LoanStatus> = new Set(OPEN_LOAN_STATUS)

function isOpen(status: LoanStatus): status is OpenLoanStatus {
  return OPEN_STATUSES.has(status)
}

/** The summary of one loan, or `null` for a loan that is no longer open. */
export function toLoanSummary(
  loan: PairLoanRow,
  viewerId: string,
  now: Date,
): FriendLoanSummary | null {
  const { status } = loan

  if (!isOpen(status)) return null

  const role: LoanRole = loan.ownerId === viewerId ? 'owner' : 'borrower'

  return {
    loanId: loan.id,
    state: isOverdue(loan, now) ? 'OVERDUE' : STATE_OF[status][role],
    role,
    status,
    title: loan.copy.edition.work.title,
    dueAt: loan.dueAt?.toISOString() ?? null,
  }
}

/** The most urgent first: the canvas order, then the nearest due day, a loan without one last. */
export function byUrgency(one: FriendLoanSummary, other: FriendLoanSummary): number {
  const byState = FRIEND_LOAN_STATES.indexOf(one.state) - FRIEND_LOAN_STATES.indexOf(other.state)

  if (byState !== 0) return byState
  if (one.dueAt !== other.dueAt) {
    if (one.dueAt === null) return 1
    if (other.dueAt === null) return -1

    return one.dueAt < other.dueAt ? -1 : 1
  }

  return one.loanId < other.loanId ? -1 : one.loanId > other.loanId ? 1 : 0
}

/** The open loans with one person, the most urgent first. */
export function openLoanSummaries(
  loans: readonly PairLoanRow[],
  viewerId: string,
  now: Date,
): FriendLoanSummary[] {
  return loans
    .map((loan) => toLoanSummary(loan, viewerId, now))
    .filter((summary) => summary !== null)
    .sort(byUrgency)
}

/** The other side of a loan between the viewer and someone. */
export function counterpartOf(loan: Pick<PairLoanRow, 'ownerId' | 'borrowerId'>, viewerId: string) {
  return loan.ownerId === viewerId ? loan.borrowerId : loan.ownerId
}

/** Per person: the most urgent open loan the viewer has with them. */
export function mostUrgentByPerson(
  loans: readonly PairLoanRow[],
  viewerId: string,
  now: Date,
): Map<string, FriendLoanSummary> {
  const byPerson = new Map<string, PairLoanRow[]>()

  for (const loan of loans) {
    const other = counterpartOf(loan, viewerId)

    if (other === null) continue
    byPerson.set(other, [...(byPerson.get(other) ?? []), loan])
  }

  const urgent = new Map<string, FriendLoanSummary>()

  for (const [person, own] of byPerson) {
    const [first] = openLoanSummaries(own, viewerId, now)

    if (first !== undefined) urgent.set(person, first)
  }

  return urgent
}
