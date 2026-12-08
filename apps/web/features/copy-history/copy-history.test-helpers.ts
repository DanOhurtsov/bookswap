import {
  copyHistoryResponseSchema,
  type CopyHistoryResponse,
  type HistoryCopy,
  type HistoryEntry,
  type NamedHistoryEntry,
} from '@bookswap/shared'

export const OWNER = { id: 'owner-1', displayName: 'Дана Олійник', handle: 'dana', avatarUrl: null }
export const VIRA = { id: 'friend-1', displayName: 'Віра Мельник', handle: 'vira', avatarUrl: null }

/** The copy as `GET /copies/:id/history` wraps it; overrides reach the edition only. */
export function historyCopy(edition: Partial<HistoryCopy['edition']> = {}): HistoryCopy {
  return {
    id: 'copy-1',
    status: 'AVAILABLE',
    condition: 'GOOD',
    edition: {
      id: 'edition-1',
      workId: 'work-1',
      translationId: null,
      publisher: 'Фоліо',
      year: 2022,
      isbn13: null,
      pageCount: null,
      coverUrl: null,
      format: 'HARDCOVER',
      textKind: 'ORIGINAL',
      lang: 'uk',
      translator: null,
      revision: 1,
      ...edition,
    },
    work: {
      id: 'work-1',
      title: 'Тигролови',
      origLang: 'uk',
      firstPubYear: 1944,
      description: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      revision: 1,
    },
    authors: [
      { id: 'author-1', name: 'Іван Багряний', nameLatin: null, role: 'AUTHOR', position: 0 },
    ],
  }
}

/** A returned loan with names, as the owner gets it; every fact is overridable. */
export function namedEntry(overrides: Partial<NamedHistoryEntry> = {}): NamedHistoryEntry {
  return {
    names: true,
    loanId: 'loan-1',
    owner: OWNER,
    borrower: VIRA,
    status: 'RETURNED',
    isOverdue: false,
    origin: 'REQUESTED',
    guestEvidence: null,
    requestedAt: '2026-05-30T09:00:00.000Z',
    respondedAt: '2026-05-31T09:00:00.000Z',
    handedAt: '2026-06-02T12:00:00.000Z',
    returnedAt: '2026-06-28T12:00:00.000Z',
    dueAt: '2026-06-30',
    ...overrides,
  }
}

/** A valid `GET /copies/:id/history` answer, parsed by the real schema. */
export function historyResponse(entries: HistoryEntry[] = []): CopyHistoryResponse {
  return copyHistoryResponseSchema.parse({ copy: historyCopy(), entries })
}
