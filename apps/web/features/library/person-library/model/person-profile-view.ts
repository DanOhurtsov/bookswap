import type { FriendLoanSummary, PersonProfile, SharedLoan } from '@bookswap/shared'
import { ApiRequestError } from '@/app/lib/api'
import { loanStatusView, shortDate, type LoanTone } from '@/components/Friends/friends-view'
import { borrowerLoanHref } from '@/features/loans'

/**
 * BS-154, «Профіль друга»: what the header, the loan banner, the counters and the side blocks say —
 * decided without React from `GET /users/:id/profile` and the shelf.
 */

/**
 * What `GET /users/:id/profile` answered. A refusal (403, 404 — blocked, gone, or no longer let in)
 * is an answer, not a failure: it REPLACES the profile in the cache, so a profile the viewer may no
 * longer see is never kept next to the error that took it away.
 */
export type ProfileAnswer = { access: 'granted'; profile: PersonProfile } | { access: 'refused' }

/** 403 and 404 are the server saying «not for you»; anything else may pass on a retry. */
export function isAccessRefusal(error: unknown): boolean {
  return error instanceof ApiRequestError && (error.status === 403 || error.status === 404)
}

export type ProfileView =
  | { kind: 'loading' }
  | { kind: 'ready'; profile: PersonProfile }
  /** The server refused: nothing of the profile is drawn, whatever was on screen before. */
  | { kind: 'unavailable' }
  | { kind: 'failed'; message: string }

/**
 * The one decision of what the page may draw. The latest answer wins: a refusal hides the profile at
 * once. A failed re-read (network, 5xx) keeps the last profile granted — it does not say access
 * ended — and a first read that failed has nothing to keep.
 */
export function profileViewOf(answer: ProfileAnswer | undefined, error: unknown): ProfileView {
  if (answer?.access === 'refused') return { kind: 'unavailable' }
  if (answer?.access === 'granted') return { kind: 'ready', profile: answer.profile }
  if (error === null || error === undefined) return { kind: 'loading' }

  return {
    kind: 'failed',
    message: error instanceof ApiRequestError ? error.message : 'Не вдалося завантажити профіль',
  }
}

/** «03.2026»: the canvas says since when, to the month. */
export function sinceMonth(iso: string): string {
  const [year = '', month = ''] = iso.slice(0, 7).split('-')

  return `${month}.${year}`
}

/**
 * «@taras · Львів · друзі з 03.2026». The city and the date are there only when the server sent them
 * — for a friend (§9); anyone else is a nickname. The canvas ends the line with the mutual friends;
 * who may see those is an open product decision, and until it is made the server sends none.
 */
export function headerMeta(profile: PersonProfile): string[] {
  const parts = [`@${profile.user.handle}`]
  const { details } = profile

  if (details?.city != null) parts.push(details.city)
  if (details?.friendsSince != null) parts.push(`друзі з ${sinceMonth(details.friendsSince)}`)

  return parts
}

/** The loan's own page, from the viewer's side: the owner's answer, or the borrower's loan. */
export function loanHref(loan: Pick<FriendLoanSummary, 'loanId' | 'role'>): string {
  return loan.role === 'borrower'
    ? borrowerLoanHref(loan.loanId)
    : `/loans?loanId=${encodeURIComponent(loan.loanId)}`
}

export interface LoanBanner {
  tone: LoanTone
  /** The bold opening of the canvas banner, when it has one. */
  lead: string | null
  text: string
  action: string
  href: string
}

/**
 * The canvas banner over the counters: the most urgent open loan between us (the server's order). A
 * request for my book is the canvas's own case — «Запит на вашу книжку «…» · поверне до …» with
 * «Відповісти»; anything else says what the friends list card says, with a way to that loan.
 */
export function loanBannerOf(open: readonly FriendLoanSummary[]): LoanBanner | null {
  const [loan] = open

  if (loan === undefined) return null

  const href = loanHref(loan)

  if (loan.role === 'owner' && loan.status === 'REQUESTED') {
    const until = loan.dueAt === null ? '' : ` · поверне до ${shortDate(loan.dueAt)}`

    return {
      tone: 'confirm',
      lead: 'Запит на вашу книжку',
      text: `«${loan.title}»${until}`,
      action: 'Відповісти',
      href,
    }
  }

  const status = loanStatusView(loan)

  return {
    tone: status.tone,
    lead: null,
    text: status.text,
    action: loan.state === 'CONFIRM' ? 'Підтвердити' : 'Відкрити позику',
    href,
  }
}

export interface HistoryLine {
  key: string
  /** Whose book travelled: mine to them (`out`), theirs to me (`in`). */
  direction: 'in' | 'out'
  text: string
  when: string
}

/** «Спільна історія»: «Ви брали «…»» / «У вас брали «…»», «повернуто 12.09.26». */
export function historyLines(history: readonly SharedLoan[]): HistoryLine[] {
  return history.map((loan) => ({
    key: loan.loanId,
    direction: loan.role === 'borrower' ? 'in' : 'out',
    text: loan.role === 'borrower' ? `Ви брали «${loan.title}»` : `У вас брали «${loan.title}»`,
    when: `повернуто ${shortDate(loan.returnedAt)}`,
  }))
}
