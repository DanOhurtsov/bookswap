import {
  SEARCH_MAX_PAGE,
  type CatalogDiscoveryResponse,
  type CatalogDiscoveryResult,
} from '@bookswap/shared'
import { ApiRequestError } from '@/app/lib/api'
import { overviewStateOf, type OverviewPage } from './use-catalog-overview'

function work(id: string): CatalogDiscoveryResult {
  return {
    work: {
      id,
      title: `Книжка ${id}`,
      origLang: null,
      firstPubYear: null,
      description: null,
      createdAt: '2024-01-01T00:00:00.000Z',
      revision: 1,
    },
    authors: [],
    editions: [],
    matchedOn: 'TITLE',
    locations: [
      {
        owner: { id: 'f', displayName: 'Олена', handle: 'olena', avatarUrl: null },
        relation: 'FRIEND',
        availableCopies: 1,
        copies: [
          {
            id: `copy-${id}`,
            editionId: 'e',
            translationId: null,
            status: 'AVAILABLE',
            expectedReturnAt: null,
            canRequest: true,
          },
        ],
      },
    ],
  }
}

function answered(ids: string[], page: number, hasMore: boolean, total = 5): OverviewPage {
  const data: CatalogDiscoveryResponse = {
    results: ids.map(work),
    page,
    pageSize: 12,
    scope: 'CIRCLE',
    total,
    hasMore,
  }

  return { status: 'success', data, error: null }
}

/** A failure the API explained: its message is what the screen says. */
const failure = () => new ApiRequestError(500, { code: 'INTERNAL_ERROR', message: 'Мережа' })

const ids = (state: ReturnType<typeof overviewStateOf>) =>
  state.status === 'ready' ? state.results.map((result) => result.work.id) : []

describe('overviewStateOf', () => {
  it('is loading until the first page answers, and its failure is the overview’s own', () => {
    expect(overviewStateOf([{ status: 'pending', data: undefined, error: null }])).toEqual({
      status: 'loading',
    })
    expect(overviewStateOf([{ status: 'error', data: undefined, error: failure() }])).toEqual({
      status: 'error',
      message: 'Мережа',
    })
  })

  it('lists every opened page in order, and offers more while the server says there is more', () => {
    const state = overviewStateOf([answered(['a', 'b'], 1, true), answered(['c', 'd'], 2, true)])

    expect(ids(state)).toEqual(['a', 'b', 'c', 'd'])
    expect(state).toMatchObject({ status: 'ready', total: 5, tail: { kind: 'more' } })
  })

  it('ends with the last page', () => {
    expect(overviewStateOf([answered(['a'], 1, false)])).toMatchObject({ tail: { kind: 'end' } })
  })

  /** Pages 1 to `count`, one work each, every one saying there is more of 500. */
  const deep = (count: number) =>
    Array.from({ length: count }, (_, index) =>
      answered([`w${String(index + 1)}`], index + 1, true, 500),
    )

  it('ends at the deepest page the server serves, even though it says there is more; the cards stay', () => {
    const state = overviewStateOf(deep(SEARCH_MAX_PAGE))

    expect(SEARCH_MAX_PAGE).toBe(20)
    expect(state).toMatchObject({ status: 'ready', total: 500, tail: { kind: 'end' } })
    expect(ids(state)).toHaveLength(SEARCH_MAX_PAGE)
  })

  it('offers more on every page before the deepest one', () => {
    for (const count of [1, 2, SEARCH_MAX_PAGE - 1]) {
      expect(overviewStateOf(deep(count))).toMatchObject({ tail: { kind: 'more' } })
    }
  })

  it('keeps the cards above a page on its way or failed, and names the failed page', () => {
    const loading = overviewStateOf([
      answered(['a'], 1, true),
      { status: 'pending', data: undefined, error: null },
    ])
    const failed = overviewStateOf([
      answered(['a'], 1, true),
      answered(['b'], 2, true),
      { status: 'error', data: undefined, error: failure() },
    ])

    expect(loading).toMatchObject({ tail: { kind: 'loading' } })
    expect(ids(loading)).toEqual(['a'])
    expect(failed).toMatchObject({ tail: { kind: 'failed', page: 3, message: 'Мережа' } })
    expect(ids(failed)).toEqual(['a', 'b'])
  })

  it('lists a work once when a book added between two reads moved it to the next page', () => {
    const state = overviewStateOf([answered(['a', 'b'], 1, true), answered(['b', 'c'], 2, false)])

    expect(ids(state)).toEqual(['a', 'b', 'c'])
  })

  it('keeps a page read before while it is read again, even when that read fails', () => {
    const stale: OverviewPage = {
      ...answered(['a'], 1, false),
      status: 'error',
      error: new Error('x'),
    }

    expect(ids(overviewStateOf([stale]))).toEqual(['a'])
  })
})
