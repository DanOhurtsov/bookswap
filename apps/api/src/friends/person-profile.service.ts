import { HttpStatus, Injectable } from '@nestjs/common'
import {
  API_ERROR_CODES,
  OPEN_LOAN_STATUS,
  PERSON_PROFILE_LIMITS,
  type PersonProfile,
  type PersonRelation,
  type SharedLoan,
} from '@bookswap/shared'
import { AccessService } from '../access/access.service'
import { relationOf } from '../access/friendship.pair'
import { ApiException } from '../common/api.exception'
import { PrismaService } from '../prisma/prisma.service'
import { HANDED_LOAN_STATUSES } from '../users/profile-summary/profile-summary.mapper'
import { PUBLIC_USER_FIELDS, toPublicUser } from '../users/user.mapper'
import { openLoanSummaries } from './friend-loans'
import { friendsSinceOf } from './friends.mapper'
import { PAIR_LOAN_SELECT, loansBetween } from './pair-facts.service'
import type { LoanStatus } from '../generated/prisma/enums'

const OPEN_LOAN_STATUSES: LoanStatus[] = [...OPEN_LOAN_STATUS]

/** A blocked pair answers as an unknown person — the same 404 as `GET /users/:id` (BS-148). */
function notFound(): ApiException {
  return new ApiException(
    API_ERROR_CODES.NOT_FOUND,
    'Користувача не знайдено',
    HttpStatus.NOT_FOUND,
  )
}

/**
 * BS-154: `GET /users/:id/profile` — «Профіль друга» apart from the shelf, which stays
 * `GET /users/:id/library` with its own rules.
 *
 * - §9: the city and the bio only for a friend (or for oneself); anyone else gets name and avatar.
 * - No mutual friends: who may see their count and who their names is an open product decision,
 *   and until it is made the profile says nothing of them.
 * - Loans: only those between exactly these two people. They are the viewer's own record, so they
 *   stay visible after the friendship ends.
 *
 * A fixed number of queries whatever the number of loans between the two.
 */
@Injectable()
export class PersonProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  async profileOf(
    viewerId: string,
    personId: string,
    now: Date = new Date(),
  ): Promise<PersonProfile> {
    const [person, pair] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: personId },
        select: { ...PUBLIC_USER_FIELDS, city: true, bio: true },
      }),
      this.access.findPair(viewerId, personId),
    ])

    if (person === null) throw notFound()

    const self = viewerId === personId
    const relation: PersonRelation = self ? 'SELF' : relationOf(pair, viewerId)

    if (relation === 'BLOCKED_BY_ME' || relation === 'BLOCKED_ME') throw notFound()

    const friends = relation === 'FRIENDS'
    const loans = self
      ? { total: 0, open: [], history: [] }
      : await this.loansWith(viewerId, personId, now)

    return {
      user: toPublicUser(person),
      relation,
      details:
        friends || self
          ? {
              city: person.city,
              bio: person.bio,
              friendsSince: pair !== null && friends ? friendsSinceOf(pair).toISOString() : null,
            }
          : null,
      loans,
    }
  }

  private async loansWith(
    viewerId: string,
    personId: string,
    now: Date,
  ): Promise<PersonProfile['loans']> {
    const between = loansBetween(viewerId, [personId])
    const [total, open, returned] = await Promise.all([
      this.prisma.loan.count({
        where: { AND: [between, { status: { in: HANDED_LOAN_STATUSES } }] },
      }),
      this.prisma.loan.findMany({
        where: { AND: [between, { status: { in: OPEN_LOAN_STATUSES } }] },
        select: PAIR_LOAN_SELECT,
      }),
      this.prisma.loan.findMany({
        where: { AND: [between, { status: 'RETURNED', returnedAt: { not: null } }] },
        select: { ...PAIR_LOAN_SELECT, returnedAt: true },
        orderBy: [{ returnedAt: 'desc' }, { id: 'desc' }],
        take: PERSON_PROFILE_LIMITS.history,
      }),
    ])

    return {
      total,
      open: openLoanSummaries(open, viewerId, now),
      history: returned.flatMap((loan): SharedLoan[] =>
        loan.returnedAt === null
          ? []
          : [
              {
                loanId: loan.id,
                role: loan.ownerId === viewerId ? 'owner' : 'borrower',
                title: loan.copy.edition.work.title,
                returnedAt: loan.returnedAt.toISOString(),
              },
            ],
      ),
    }
  }
}
