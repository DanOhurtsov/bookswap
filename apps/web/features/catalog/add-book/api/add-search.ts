import {
  addSearchExternalResponseSchema,
  addSearchRequestSchema,
  addSearchResponseSchema,
  bookLookupResponseSchema,
  libraryResponseSchema,
  quickAddResponseSchema,
  type AddSearchExternalItem,
  type AddSearchResponse,
  type BookLookupResult,
  type LibraryResponse,
  type QuickAddRequest,
  type QuickAddResponse,
} from '@bookswap/shared'
import { apiRequest } from '@/app/lib/api'
import type { ExternalHalfResponse } from '../model/external-search-state'

/**
 * Локальна половина списку сторінки додавання: ОДНА картка — ОДНЕ конкретне видання.
 * `page` і `pageSize` надсилаються завжди явно: обидві половини списку мають питати ту саму
 * сторінку.
 */
export async function searchAddItems(
  query: string,
  page: number,
  pageSize: number,
  signal?: AbortSignal,
): Promise<AddSearchResponse> {
  const { q } = addSearchRequestSchema.parse({ q: query, page, pageSize })

  return apiRequest(
    `/me/library/add-search?q=${encodeURIComponent(q)}&page=${String(page)}&pageSize=${String(pageSize)}`,
    { schema: addSearchResponseSchema, ...(signal === undefined ? {} : { signal }) },
  )
}

/**
 * Одна серверна операція «додати до бібліотеки». Повтор із тим самим `operationId` і тим самим
 * вмістом безпечний: сервер поверне вже створений примірник, а не додасть новий.
 */
export function quickAdd(request: QuickAddRequest): Promise<QuickAddResponse> {
  return apiRequest('/me/library/quick-add', {
    method: 'POST',
    body: request,
    schema: quickAddResponseSchema,
  })
}

/**
 * Зовнішня половина того самого списку. Записи, що вже є нашими виданнями, приходять локальними картками
 * (`EDITION`) — сервер підставляє їх ДО нарізання сторінки. Форма вирівняна під `ExternalHalfResponse`
 * (`results`), щоб один хук обслуговував і цей список, і `/catalog`.
 */
export async function searchAddExternal(
  query: string,
  page: number,
  pageSize: number,
  signal?: AbortSignal,
): Promise<ExternalHalfResponse<AddSearchExternalItem>> {
  const response = await apiRequest(
    `/me/library/add-search/external?q=${encodeURIComponent(query)}&page=${String(page)}&pageSize=${String(pageSize)}`,
    { schema: addSearchExternalResponseSchema, ...(signal === undefined ? {} : { signal }) },
  )

  return {
    results: response.items,
    sources: response.sources,
    page: response.page,
    pageSize: response.pageSize,
    more: response.more,
    complete: response.complete,
    ...(response.spellingSuggestion === undefined
      ? {}
      : { spellingSuggestion: response.spellingSuggestion }),
  }
}

/** Точний пошук за ISBN у зовнішніх джерелах: метадані для картки «Додати», ніщо не створюється. */
export async function lookupIsbn(isbn: string, signal?: AbortSignal): Promise<BookLookupResult> {
  const response = await apiRequest(`/catalog/lookup?isbn=${encodeURIComponent(isbn)}`, {
    schema: bookLookupResponseSchema,
    ...(signal === undefined ? {} : { signal }),
  })

  return response.result
}

/**
 * The person's active copies, grouped by edition: `GET /me/library` with no filter and without the archive.
 * The one source the refine screen asks whether an edition is already on the shelf — whatever the search
 * page happened to show.
 */
export function fetchOwnLibrary(signal?: AbortSignal): Promise<LibraryResponse> {
  return apiRequest('/me/library', {
    schema: libraryResponseSchema,
    ...(signal === undefined ? {} : { signal }),
  })
}
