import type { Friend, FriendRequest } from '@bookswap/shared'
import { otherIdOf } from '../access/friendship.pair'
import { toPublicUser, type PublicUserRow } from '../users/user.mapper'

/**
 * Рядок пари разом з обома учасниками. Описано структурно, бо `include` Prisma
 * породжує анонімний тип, а звужувати його до згенерованих внутрішніх імен —
 * залежність від деталей клієнта.
 */
export interface FriendshipWithUsers {
  id: string
  userAId: string
  userBId: string
  requestedById: string
  createdAt: Date
  respondedAt: Date | null
  userA: PublicUserRow
  userB: PublicUserRow
}

/** Другий учасник пари — той, кого показуємо тому, хто дивиться. */
function counterpart(friendship: FriendshipWithUsers, viewerId: string): PublicUserRow {
  return otherIdOf(friendship, viewerId) === friendship.userAId
    ? friendship.userA
    : friendship.userB
}

/** BS-154: what the friends list card adds to the pair, counted by `PairFactsService`. */
export type FriendFacts = Pick<Friend, 'bookCount' | 'activeLoan'>

export function toFriend(
  friendship: FriendshipWithUsers,
  viewerId: string,
  facts: FriendFacts,
): Friend {
  return {
    ...facts,
    user: toPublicUser(counterpart(friendship, viewerId)),
    friendsSince: friendsSinceOf(friendship).toISOString(),
  }
}

/**
 * The transitions stamp `respondedAt` on an ACCEPTED row, but a row may also come from the seed. Its
 * creation date is the closest true approximation, and better than a `null` in the contract that the
 * web would have to handle on its own.
 */
export function friendsSinceOf(
  friendship: Pick<FriendshipWithUsers, 'respondedAt' | 'createdAt'>,
): Date {
  return friendship.respondedAt ?? friendship.createdAt
}

export function toFriendRequest(friendship: FriendshipWithUsers, viewerId: string): FriendRequest {
  return {
    // §8 адресує запит, а не людину: саме цей id іде в PATCH /friends/requests/:id.
    id: friendship.id,
    user: toPublicUser(counterpart(friendship, viewerId)),
    createdAt: friendship.createdAt.toISOString(),
  }
}
