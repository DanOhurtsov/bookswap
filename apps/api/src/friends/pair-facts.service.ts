import { Injectable } from '@nestjs/common'
import { OPEN_LOAN_STATUS, type FriendLoanSummary } from '@bookswap/shared'
import type { ViewerRole } from '../access/visibility'
import { PrismaService } from '../prisma/prisma.service'
import { mostUrgentByPerson, type PairLoanRow } from './friend-loans'
import { visibleCopyCounts } from './pair-facts'
import type { Prisma } from '../generated/prisma/client'
import type { LoanStatus } from '../generated/prisma/enums'

const OPEN_LOAN_STATUSES: LoanStatus[] = [...OPEN_LOAN_STATUS]

export const PAIR_LOAN_SELECT = {
  id: true,
  ownerId: true,
  borrowerId: true,
  status: true,
  dueAt: true,
  copy: { select: { edition: { select: { work: { select: { title: true } } } } } },
} as const satisfies Prisma.LoanSelect

/** Loans between the viewer and any of `otherIds` — and nobody else's (BS-154). */
export function loansBetween(viewerId: string, otherIds: string[]): Prisma.LoanWhereInput {
  return {
    OR: [
      { ownerId: viewerId, borrowerId: { in: otherIds } },
      { borrowerId: viewerId, ownerId: { in: otherIds } },
    ],
  }
}

/**
 * BS-154: the facts about a pair the friends list and a friend's profile show — the books the
 * viewer can see, the open loans between the two — for many people at once. Each method reads a fixed number of queries whatever
 * the number of people (CONVENTIONS §8.6); the counting itself is in `pair-facts.ts` and
 * `friend-loans.ts`.
 */
@Injectable()
export class PairFactsService {
  constructor(private readonly prisma: PrismaService) {}

  /** The copies `role` may see on each of these shelves; `null` for a shelf closed to `role`. */
  async visibleBookCounts(
    ownerIds: string[],
    role: ViewerRole,
  ): Promise<Map<string, number | null>> {
    if (ownerIds.length === 0) return new Map()

    const [owners, groups] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: ownerIds } },
        select: { id: true, libraryVisibility: true },
      }),
      // The same copies `LibraryService.listOf` reads: an archived copy is on no shelf.
      this.prisma.copy.groupBy({
        by: ['ownerId', 'visibility'],
        where: { ownerId: { in: ownerIds }, archivedAt: null },
        _count: { _all: true },
      }),
    ])

    return visibleCopyCounts(
      owners,
      groups.map((group) => ({
        ownerId: group.ownerId,
        visibility: group.visibility,
        count: group._count._all,
      })),
      role,
    )
  }

  /** The most urgent open loan the viewer has with each of these people. */
  async urgentLoans(
    viewerId: string,
    otherIds: string[],
    now: Date,
  ): Promise<Map<string, FriendLoanSummary>> {
    if (otherIds.length === 0) return new Map()

    const loans: PairLoanRow[] = await this.prisma.loan.findMany({
      where: { AND: [loansBetween(viewerId, otherIds), { status: { in: OPEN_LOAN_STATUSES } }] },
      select: PAIR_LOAN_SELECT,
    })

    return mostUrgentByPerson(loans, viewerId, now)
  }
}
