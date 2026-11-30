import {
  friendshipStateResponseSchema,
  personProfileSchema,
  publicUserSchema,
  type CreateFriendRequest,
  type FriendshipStateResponse,
  type PersonProfile,
  type PublicUser,
} from '@bookswap/shared'
import { apiRequest } from '@/app/lib/api'

/** `GET /users/handles/:handle` — the person at `/u/<handle>`; 404 for unknown and blocked alike. */
export function fetchPersonByHandle(handle: string, signal?: AbortSignal): Promise<PublicUser> {
  return apiRequest(`/users/handles/${encodeURIComponent(handle)}`, {
    schema: publicUserSchema,
    signal,
  })
}

/** `GET /users/:id` — the same person by id, for old `/users/<id>/library` addresses. */
export function fetchPersonById(id: string, signal?: AbortSignal): Promise<PublicUser> {
  return apiRequest(`/users/${encodeURIComponent(id)}`, { schema: publicUserSchema, signal })
}

/**
 * BS-154: `GET /users/:id/profile` — what «Профіль друга» shows besides the shelf: the relation, the
 * full profile for a friend, the loans between the two of us.
 */
export function fetchPersonProfile(id: string, signal?: AbortSignal): Promise<PersonProfile> {
  return apiRequest(`/users/${encodeURIComponent(id)}/profile`, {
    schema: personProfileSchema,
    signal,
  })
}

/**
 * `POST /friends/requests` — a new request, or, to someone who asked first, the consent (§6.2): the
 * server answers with the pair as it now is.
 */
export function requestFriendship(userId: string): Promise<FriendshipStateResponse> {
  const body: CreateFriendRequest = { userId }

  return apiRequest('/friends/requests', {
    method: 'POST',
    body,
    schema: friendshipStateResponseSchema,
  })
}

/** `DELETE /friends/:userId` — §5.2: open loans between us stay as they are. */
export function removeFriend(userId: string): Promise<void> {
  return apiRequest(`/friends/${encodeURIComponent(userId)}`, { method: 'DELETE' })
}

/** `POST /friends/:userId/block`. */
export function blockPerson(userId: string): Promise<void> {
  return apiRequest(`/friends/${encodeURIComponent(userId)}/block`, { method: 'POST' })
}
