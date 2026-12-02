import {
  copyHistoryResponseSchema,
  copyResponseSchema,
  ownBookResponseSchema,
  type CopyHistoryResponse,
  type CopyResponse,
  type OwnBookResponse,
  type UpdateCopyRequest,
} from '@bookswap/shared'
import { apiRequest } from '@/app/lib/api'

const copyPath = (entryId: string): string => `/me/library/${encodeURIComponent(entryId)}`

/** `GET /me/library/copies/:id` — one copy of the signed-in owner, 404 for anyone else's. */
export function fetchOwnBook(entryId: string, signal?: AbortSignal): Promise<OwnBookResponse> {
  return apiRequest(`/me/library/copies/${encodeURIComponent(entryId)}`, {
    schema: ownBookResponseSchema,
    signal,
  })
}

/**
 * `GET /copies/:id/history` — every loan of this copy. The owner always gets the names (§9); a
 * guest borrower comes without one, as everywhere else.
 */
export function fetchCopyHistory(
  entryId: string,
  signal?: AbortSignal,
): Promise<CopyHistoryResponse> {
  return apiRequest(`/copies/${encodeURIComponent(entryId)}/history`, {
    schema: copyHistoryResponseSchema,
    signal,
  })
}

/** `PATCH /me/library/:id`: the fields the edit form changes, or the owner's status alone. */
export function updateOwnCopy(entryId: string, body: UpdateCopyRequest): Promise<CopyResponse> {
  return apiRequest(copyPath(entryId), { method: 'PATCH', body, schema: copyResponseSchema })
}

/** `POST /me/library/:id/archive` — the copy leaves the shelf; its loans stay (Stage 10, 10c). */
export function archiveOwnCopy(entryId: string): Promise<CopyResponse> {
  return apiRequest(`${copyPath(entryId)}/archive`, { method: 'POST', schema: copyResponseSchema })
}

/** `DELETE /me/library/:id` — only for a copy that never had a loan; the server says no otherwise. */
export function deleteOwnCopy(entryId: string): Promise<void> {
  return apiRequest(copyPath(entryId), { method: 'DELETE' })
}
