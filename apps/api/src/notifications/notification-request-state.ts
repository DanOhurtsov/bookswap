import type { Notification } from '@bookswap/shared'
import type { PrismaService } from '../prisma/prisma.service'

type RequestStatus = NonNullable<Notification['requestStatus']>
type RequestState = { status: RequestStatus; respondedAt?: Date | null }

/**
 * Resolve request notifications against their source of truth. This also covers notifications
 * written before the request was answered from another screen or through Telegram.
 */
export async function resolveNotificationRequests(
  db: Pick<PrismaService, 'friendship' | 'loan'>,
  userId: string,
  notifications: readonly Notification[],
): Promise<Map<string, RequestState>> {
  const newestFriendRequest = new Map<string, string>()
  const loanIds = new Set<string>()

  for (const { id, type, payload } of notifications) {
    if (type === 'FRIEND_REQUESTED' && payload.friendshipId !== undefined) {
      // Input is newest first. Declining and re-requesting can reuse the same friendship row.
      if (!newestFriendRequest.has(payload.friendshipId)) {
        newestFriendRequest.set(payload.friendshipId, id)
      }
    }

    if (type === 'LOAN_REQUESTED' && payload.loanId !== undefined) loanIds.add(payload.loanId)
  }

  const [friendships, loans] = await Promise.all([
    newestFriendRequest.size === 0
      ? []
      : db.friendship.findMany({
          where: {
            id: { in: [...newestFriendRequest.keys()] },
            OR: [{ userAId: userId }, { userBId: userId }],
            requestedById: { not: userId },
          },
          select: { id: true, status: true, requestedById: true, respondedAt: true },
        }),
    loanIds.size === 0
      ? []
      : db.loan.findMany({
          where: { id: { in: [...loanIds] }, ownerId: userId, origin: 'REQUESTED' },
          select: { id: true, status: true, respondedAt: true },
        }),
  ])
  const friendshipById = new Map(friendships.map((friendship) => [friendship.id, friendship]))
  const loanById = new Map(loans.map((loan) => [loan.id, loan]))
  const states = new Map<string, RequestState>()

  for (const { id, type, payload } of notifications) {
    if (type === 'FRIEND_REQUESTED' && payload.friendshipId !== undefined) {
      const request = friendshipById.get(payload.friendshipId)

      if (
        request === undefined ||
        request.requestedById !== payload.actorId ||
        newestFriendRequest.get(payload.friendshipId) !== id
      ) {
        states.set(id, { status: 'closed' })
      } else {
        const status =
          request.status === 'PENDING'
            ? 'pending'
            : request.status === 'BLOCKED'
              ? 'closed'
              : 'answered'

        states.set(id, { status, respondedAt: request.respondedAt })
      }
    }

    if (type === 'LOAN_REQUESTED' && payload.loanId !== undefined) {
      const loan = loanById.get(payload.loanId)

      // Imported legacy notifications may have no matching loan. Keep their explicit read state
      // unless a matching loan provides evidence that its request was resolved.
      if (loan === undefined) continue

      const status =
        loan.status === 'REQUESTED'
          ? 'pending'
          : loan.status === 'CANCELLED' && loan.respondedAt === null
            ? 'closed'
            : 'answered'

      states.set(id, { status, respondedAt: loan.respondedAt })
    }
  }

  return states
}

export function withRequestState(
  notification: Notification,
  state: RequestState | undefined,
): Notification {
  if (state === undefined) return notification

  return {
    ...notification,
    requestStatus: state.status,
    // Older withdrawn or deleted requests have no resolution timestamp. Keep the read marker
    // stable across fetches and preserve any explicit read time.
    readAt:
      notification.readAt ??
      (state.status === 'pending'
        ? null
        : (state.respondedAt?.toISOString() ?? notification.createdAt)),
  }
}
