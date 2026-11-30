import { z } from 'zod'
import { FRIEND_RELATION } from '../domain/friendship'
import { loanRoleSchema } from '../domain/loan'
import { friendLoanSummarySchema } from './friendship'
import { publicUserSchema } from './user'

/**
 * BS-154: `GET /users/:id/profile` — what «Профіль друга» shows about a person besides their shelf.
 * The shelf itself stays `GET /users/:id/library`: it already carries what the viewer may see and
 * ask for, copy by copy, and a second copy of those rules here would drift from the first.
 */
export const PERSON_PROFILE_LIMITS = {
  /** Returned loans in «Спільна історія». */
  history: 5,
} as const

/** The pair as the viewer sees it; `SELF` for one's own address. */
export const PERSON_RELATION = [...FRIEND_RELATION, 'SELF'] as const

export const personRelationSchema = z.enum(PERSON_RELATION)

export type PersonRelation = z.infer<typeof personRelationSchema>

/** One returned loan between the two: «Ви брали «…»» / «У вас брали «…»». */
export const sharedLoanSchema = z.object({
  loanId: z.string(),
  /** The viewer's side of it. */
  role: loanRoleSchema,
  title: z.string(),
  returnedAt: z.iso.datetime(),
})

export type SharedLoan = z.infer<typeof sharedLoanSchema>

export const personProfileSchema = z.object({
  user: publicUserSchema,
  relation: personRelationSchema,
  /**
   * §9, «Профіль»: the full profile for a friend (and for oneself), name and avatar for anyone else.
   * `null` is «not yours to see», not «empty»: a friend without a city has `city: null` here instead.
   */
  details: z
    .object({
      city: z.string().nullable(),
      bio: z.string().nullable(),
      /** `null` on one's own address only. */
      friendsSince: z.iso.datetime().nullable(),
    })
    .nullable(),
  // No mutual friends yet: who may see their count and who their names is an open product decision
  // (BS-154), and until it is made the server sends nothing about them.
  /**
   * Loans between exactly these two people — the viewer's own record, so they are shown whatever the
   * pair is now. `open` is ordered by `FRIEND_LOAN_STATES`, the most urgent first.
   */
  loans: z.object({
    /** Every loan that reached the borrower, either way: «позик між вами». */
    total: z.number().int().nonnegative(),
    open: z.array(friendLoanSummarySchema),
    history: z.array(sharedLoanSchema),
  }),
})

export type PersonProfile = z.infer<typeof personProfileSchema>
