import {
  ownBookResponseSchema,
  type NamedHistoryEntry,
  type OwnBookResponse,
  type OwnCopy,
} from '@bookswap/shared'

/** A valid `GET /me/library/copies/:id` answer; `copy` overrides tweak the owner's copy only. */
export function ownBookFixture(copy: Partial<OwnCopy> = {}): OwnBookResponse {
  return ownBookResponseSchema.parse({
    copy: {
      id: 'copy-1',
      status: 'AVAILABLE',
      visibility: 'FRIENDS',
      condition: 'GOOD',
      note: 'з автографом',
      acquiredAt: '2026-03-01',
      createdAt: '2026-03-01T10:00:00.000Z',
      isHome: true,
      holder: null,
      activeLoan: null,
      pendingRequestCount: 0,
      ...copy,
    },
    edition: {
      id: 'edition-1',
      workId: 'work-1',
      translationId: null,
      publisher: 'А-БА-БА-ГА-ЛА-МА-ГА',
      year: 2019,
      isbn13: null,
      pageCount: null,
      coverUrl: null,
      format: 'HARDCOVER',
      textKind: 'ORIGINAL',
      lang: 'uk',
      translator: null,
      revision: 1,
    },
    work: {
      id: 'work-1',
      title: 'Кобзар',
      origLang: 'uk',
      firstPubYear: 1840,
      description: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      revision: 1,
    },
    authors: [
      { id: 'author-1', name: 'Тарас Шевченко', nameLatin: null, role: 'AUTHOR', position: 0 },
    ],
  })
}

export const MARTA = {
  id: 'friend-1',
  displayName: 'Марта Коваль',
  handle: 'marta',
  avatarUrl: null,
}

const OWNER = { id: 'owner-1', displayName: 'Власник', handle: 'owner', avatarUrl: null }

/** A loan of this copy as `GET /copies/:id/history` names it to the owner; dates are overridable. */
export function namedEntry(overrides: Partial<NamedHistoryEntry> = {}): NamedHistoryEntry {
  return {
    names: true,
    loanId: 'loan-1',
    owner: OWNER,
    borrower: MARTA,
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
