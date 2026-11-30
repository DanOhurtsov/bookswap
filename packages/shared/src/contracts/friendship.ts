import { z } from 'zod'
import { friendRelationSchema } from '../domain/friendship'
import { loanRoleSchema, openLoanStatusSchema } from '../domain/loan'
import { publicUserSchema } from './user'

/**
 * §6.2 і §8, блок «Дружба».
 *
 * Назовні йде не `FriendshipStatus`, а `FriendRelation` — стан пари з погляду
 * того, хто питає. Чому саме так, описано в `domain/friendship.ts`.
 */

/**
 * BS-154: how one open loan between me and a friend stands, from my side. The order is the canvas
 * priority — the most urgent first. The server picks a friend's summary by it; the «Спершу з
 * активними позиками» sort follows it too, a `REQUEST` counting as no loan yet:
 *
 * - `OVERDUE` — handed over and past its due day (§5.2), whichever of us holds the book;
 * - `CONFIRM` — waiting for me as the borrower: «отримав» on an approved loan, or the owner's record
 *   of a loan (`PENDING_CONFIRMATION`);
 * - `BORROWING` — the friend's book is with me;
 * - `LENDING` — my book is with the friend (handed over, or recorded and waiting for them);
 * - `REQUEST` — not with anyone yet: a request either way, or a request I approved and the friend
 *   has not collected.
 */
export const FRIEND_LOAN_STATES = ['OVERDUE', 'CONFIRM', 'BORROWING', 'LENDING', 'REQUEST'] as const

export const friendLoanStateSchema = z.enum(FRIEND_LOAN_STATES)

export type FriendLoanState = z.infer<typeof friendLoanStateSchema>

/** One open loan between two people, as one of them sees it. */
export const friendLoanSummarySchema = z.object({
  loanId: z.string(),
  state: friendLoanStateSchema,
  /** My side of the loan. */
  role: loanRoleSchema,
  status: openLoanStatusSchema,
  /** The work's title: what the canvas names the loan by. */
  title: z.string(),
  dueAt: z.iso.datetime().nullable(),
})

export type FriendLoanSummary = z.infer<typeof friendLoanSummarySchema>

/**
 * Запис у списку друзів. §9: про іншого видно лише імʼя та аватар.
 *
 * BS-154: and what the friends list card shows about the pair, all computed by the server in a fixed
 * number of queries, whatever the number of friends.
 */
export const friendSchema = z.object({
  user: publicUserSchema,
  friendsSince: z.iso.datetime(),
  /**
   * The friend's copies I can see — the same set `GET /users/:id/library` gives me (§9). `null` when
   * their library is closed to friends (`PRIVATE`): «0 книжок» would claim an empty shelf.
   */
  bookCount: z.number().int().nonnegative().nullable(),
  // No mutual friends yet: who may see their count and who their names is an open product decision
  // (BS-154), and until it is made the server sends nothing about them.
  /** The most urgent open loan between the two of us (`FRIEND_LOAN_STATES`), or none. */
  activeLoan: friendLoanSummarySchema.nullable(),
})

export type Friend = z.infer<typeof friendSchema>

export const friendListResponseSchema = z.object({
  friends: z.array(friendSchema),
})

export type FriendListResponse = z.infer<typeof friendListResponseSchema>

/**
 * Запит у друзі. `id` — це id рядка `Friendship`, і саме він іде в
 * `PATCH /friends/requests/:id` (§8): ендпоінт адресує запит, а не людину.
 */
export const friendRequestSchema = z.object({
  id: z.string(),
  user: publicUserSchema,
  createdAt: z.iso.datetime(),
})

export type FriendRequest = z.infer<typeof friendRequestSchema>

/**
 * Вхідні й вихідні одним відгуком.
 *
 * Обидва списки завжди разом, бо сторінка показує їх разом і потребує узгодженого
 * зрізу: між двома окремими запитами хтось устигне прийняти запит, і людина
 * побачить його одночасно і серед вхідних, і серед друзів.
 */
export const friendRequestsResponseSchema = z.object({
  incoming: z.array(friendRequestSchema),
  outgoing: z.array(friendRequestSchema),
})

export type FriendRequestsResponse = z.infer<typeof friendRequestsResponseSchema>

/** Перевіряється як непорожній рядок розумної довжини: формат id — деталь БД, не контракту. */
export const userIdSchema = z.string().trim().min(1, 'Не вказано користувача').max(64)

export const createFriendRequestSchema = z.object({
  userId: userIdSchema,
})

export type CreateFriendRequest = z.infer<typeof createFriendRequestSchema>

export const FRIEND_REQUEST_ACTIONS = ['accept', 'decline'] as const

export const friendRequestActionSchema = z.enum(FRIEND_REQUEST_ACTIONS)

export type FriendRequestAction = z.infer<typeof friendRequestActionSchema>

/** §8: одне поле `action` замість двох ендпоінтів — усі переходи крізь одну точку. */
export const respondFriendRequestSchema = z.object({
  action: friendRequestActionSchema,
})

export type RespondFriendRequest = z.infer<typeof respondFriendRequestSchema>

/**
 * Відповідь на дію, що змінює звʼязок.
 *
 * Повертається `relation`, а не порожній 204: взаємний запит одразу дає `FRIENDS`
 * (обидві сторони висловили той самий намір), і фронт мусить це побачити, а не
 * припускати `REQUEST_SENT`.
 */
export const friendshipStateResponseSchema = z.object({
  relation: friendRelationSchema,
})

export type FriendshipStateResponse = z.infer<typeof friendshipStateResponseSchema>
