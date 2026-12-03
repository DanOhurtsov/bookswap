import type { LibraryGroup, LibraryResponse } from '@bookswap/shared'
import { ApiRequestError } from '@/app/lib/api'
import {
  activeCopiesOf,
  editionAddState,
  libraryCheckOf,
  type LibraryCheck,
  type LibraryQueryState,
} from './edition-ownership'
import type { QuickAddSlot } from './quick-add-slots'

function group(editionId: string, copies: number): LibraryGroup {
  return {
    edition: { id: editionId } as LibraryGroup['edition'],
    work: { id: 'work-1' } as LibraryGroup['work'],
    authors: [],
    copies: Array.from({ length: copies }, (_, index) => ({
      id: `${editionId}-copy-${String(index)}`,
    })) as LibraryGroup['copies'],
    counts: { total: copies, home: copies, out: 0 },
  }
}

const library: LibraryResponse = { groups: [group('e-1', 2), group('e-2', 1)] }

const query = (overrides: Partial<LibraryQueryState>): LibraryQueryState => ({
  status: 'pending',
  data: undefined,
  error: null,
  isFetching: true,
  isFetchedAfterMount: false,
  ...overrides,
})

describe('libraryCheckOf', () => {
  it('known only once the library was read since the screen opened', () => {
    expect(
      libraryCheckOf(query({ status: 'success', data: library, isFetchedAfterMount: true })),
    ).toEqual({ status: 'known', library })
  })

  it('a cached answer from before the screen opened is still a check, not an answer', () => {
    expect(
      libraryCheckOf(
        query({ status: 'success', data: library, isFetching: true, isFetchedAfterMount: false }),
      ),
    ).toEqual({ status: 'checking' })
  })

  it('the first read in flight is a check', () => {
    expect(libraryCheckOf(query({}))).toEqual({ status: 'checking' })
  })

  it('a failed read says why; asked again, it is a check again', () => {
    const error = new ApiRequestError(500, {
      code: 'INTERNAL_ERROR',
      message: 'Сервер недоступний',
    })

    expect(
      libraryCheckOf(
        query({ status: 'error', error, isFetching: false, isFetchedAfterMount: true }),
      ),
    ).toEqual({ status: 'failed', message: 'Сервер недоступний' })
    expect(
      libraryCheckOf(
        query({ status: 'error', error, isFetching: true, isFetchedAfterMount: true }),
      ),
    ).toEqual({ status: 'checking' })
  })
})

describe('activeCopiesOf', () => {
  it('counts the copies of exactly this edition', () => {
    expect(activeCopiesOf(library, 'e-1')).toBe(2)
    expect(activeCopiesOf(library, 'e-2')).toBe(1)
  })

  it('an edition the library does not list has none, wherever the search page was', () => {
    expect(activeCopiesOf(library, 'e-3')).toBe(0)
    expect(activeCopiesOf({ groups: [] }, 'e-1')).toBe(0)
  })
})

describe('editionAddState', () => {
  const known: LibraryCheck = { status: 'known', library }
  const checking: LibraryCheck = { status: 'checking' }
  const failed: LibraryCheck = { status: 'failed', message: 'мережа' }
  const target = { kind: 'EXISTING_EDITION' as const, editionId: 'e-3' }
  const pending: QuickAddSlot = {
    status: 'pending',
    operationId: 'op',
    request: { operationId: 'op', target },
    added: 0,
  }
  const unknown: QuickAddSlot = { ...pending, status: 'unknown', message: 'мережа' }
  const rejected: QuickAddSlot = { status: 'rejected', added: 0, message: 'ні' }
  const confirmed: QuickAddSlot = { status: 'done', added: 1, copyId: 'c', editionId: 'e-3' }

  it('in the library: owned, nothing held — «✓» and one more copy', () => {
    expect(editionAddState(undefined, known, 'e-2')).toEqual({ owned: true, held: undefined })
  })

  it('known to be absent: the ordinary first add', () => {
    expect(editionAddState(undefined, known, 'e-3')).toEqual({ owned: false, held: undefined })
    expect(editionAddState(rejected, known, 'e-3')).toEqual({ owned: false, held: undefined })
  })

  it('checking or failed: no first add, and the reason', () => {
    expect(editionAddState(undefined, checking, 'e-3')).toEqual({ owned: false, held: checking })
    expect(editionAddState(rejected, failed, 'e-3')).toEqual({ owned: false, held: failed })
  })

  it('an operation already started is retried as it is, whatever the library check does', () => {
    expect(editionAddState(pending, checking, 'e-3').held).toBeUndefined()
    expect(editionAddState(unknown, failed, 'e-3').held).toBeUndefined()
  })

  it('an add this session confirmed is owned before the library is read', () => {
    expect(editionAddState(confirmed, checking, 'e-3')).toEqual({ owned: true, held: undefined })
  })
})
