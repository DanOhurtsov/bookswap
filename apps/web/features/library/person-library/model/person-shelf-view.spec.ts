import type { VisibleCopy, VisibleLibraryGroup } from '@bookswap/shared'
import { filterShelf, shelfBooks, shelfCounts } from './person-shelf-view'

function copyOf(overrides: Partial<VisibleCopy> = {}): VisibleCopy {
  return {
    id: 'copy-1',
    status: 'AVAILABLE',
    condition: 'GOOD',
    isHome: true,
    holder: null,
    myActiveLoan: null,
    canRequest: true,
    expectedReturnAt: null,
    ...overrides,
  }
}

function groupOf(
  id: string,
  title: string,
  copies: VisibleCopy[],
  overrides: Partial<VisibleLibraryGroup> = {},
): VisibleLibraryGroup {
  return {
    edition: { id: `ed-${id}`, coverUrl: null } as VisibleLibraryGroup['edition'],
    work: { id: `work-${id}`, title } as VisibleLibraryGroup['work'],
    authors: [{ id: 'a', name: 'Франк Герберт', nameLatin: null, role: 'AUTHOR', position: 0 }],
    copies,
    counts: { total: copies.length, home: 0, out: 0 },
    inWishlist: false,
    ...overrides,
  } as VisibleLibraryGroup
}

describe('shelfBooks', () => {
  it('offers «Попросити» for the copy the server lets this viewer ask for', () => {
    const [book] = shelfBooks([
      groupOf('a', 'Дюна', [copyOf({ id: 'c1', canRequest: false }), copyOf({ id: 'c2' })]),
    ])

    expect(book?.action).toEqual({ kind: 'request', copy: expect.objectContaining({ id: 'c2' }) })
    expect(book?.availability).toEqual({ tone: 'free', text: 'Вільна', short: 'Вільна' })
  })

  it('puts the viewer’s own loan first: a link to it, never a second request (§5.1)', () => {
    const [book] = shelfBooks([
      groupOf('a', 'Дюна', [
        copyOf({ id: 'c1', canRequest: true }),
        copyOf({
          id: 'c2',
          canRequest: false,
          myActiveLoan: { id: 'loan-9', status: 'REQUESTED' },
        }),
      ]),
    ])

    expect(book?.action).toEqual({
      kind: 'mine',
      label: 'Запит надіслано',
      href: '/loans?loanId=loan-9&role=borrower',
    })
  })

  it.each([
    ['APPROVED', 'Домовлено — заберіть'],
    ['PENDING_CONFIRMATION', 'Підтвердьте позику'],
    ['HANDED_OVER', 'Книжка у вас'],
  ] as const)('names my %s loan «%s»', (status, label) => {
    const [book] = shelfBooks([
      groupOf('a', 'Дюна', [copyOf({ canRequest: false, myActiveLoan: { id: 'l', status } })]),
    ])

    expect(book?.action).toMatchObject({ kind: 'mine', label })
  })

  it('says when a lent book is expected back, the earliest of its copies (§6.5)', () => {
    const [book] = shelfBooks([
      groupOf('a', 'Дюна', [
        copyOf({
          status: 'LENT_OUT',
          isHome: false,
          canRequest: false,
          expectedReturnAt: '2026-12-20',
        }),
        copyOf({
          status: 'RESERVED',
          isHome: true,
          canRequest: false,
          expectedReturnAt: '2026-12-14',
        }),
      ]),
    ])

    expect(book?.action).toEqual({ kind: 'unavailable' })
    expect(book?.isFree).toBe(false)
    expect(book?.availability).toEqual({
      tone: 'out',
      text: 'Позичена до 14.12.26',
      short: 'До 14.12.26',
    })
  })

  it('marks a free book from the wishlist, and a book away without a date', () => {
    const [wished, away] = shelfBooks([
      groupOf('a', 'Дюна', [copyOf()], { inWishlist: true }),
      groupOf('b', 'Тигролови', [copyOf({ status: 'UNAVAILABLE', canRequest: false })]),
    ])

    expect(wished?.availability.text).toBe('Вільна · є у вашому вішлісті')
    expect(away?.availability).toEqual({
      tone: 'out',
      text: 'Зараз недоступна',
      short: 'Недоступна',
    })
  })

  it('a free copy a stranger may not ask for is free and still not requestable', () => {
    const [book] = shelfBooks([groupOf('a', 'Дюна', [copyOf({ canRequest: false })])])

    expect(book?.isFree).toBe(true)
    expect(book?.action).toEqual({ kind: 'unavailable' })
  })
})

describe('filterShelf', () => {
  const books = shelfBooks([
    groupOf('a', 'Дюна', [copyOf()]),
    groupOf('b', 'Тигролови', [copyOf({ status: 'LENT_OUT', isHome: false, canRequest: false })], {
      authors: [{ id: 'b', name: 'Іван Багряний', nameLatin: null, role: 'AUTHOR', position: 0 }],
    }),
    groupOf('c', 'Фундація', [copyOf()], { inWishlist: true }),
  ])
  const titles = (list: ReturnType<typeof filterShelf>) => list.map((book) => book.title)

  it('narrows by the chip', () => {
    expect(titles(filterShelf(books, '', 'all'))).toEqual(['Дюна', 'Тигролови', 'Фундація'])
    expect(titles(filterShelf(books, '', 'free'))).toEqual(['Дюна', 'Фундація'])
    expect(titles(filterShelf(books, '', 'wishlist'))).toEqual(['Фундація'])
  })

  it('searches the title and the author in any case, together with the chip', () => {
    expect(titles(filterShelf(books, '  БАГРЯН ', 'all'))).toEqual(['Тигролови'])
    expect(titles(filterShelf(books, 'багрян', 'free'))).toEqual([])
    expect(titles(filterShelf(books, 'дюн', 'all'))).toEqual(['Дюна'])
  })
})

describe('shelfCounts', () => {
  it('counts copies, as the friends list card does, and the copies I may ask for', () => {
    const groups = [
      groupOf('a', 'Дюна', [copyOf(), copyOf({ canRequest: false })]),
      groupOf('b', 'Тигролови', [copyOf({ canRequest: false })]),
    ]

    expect(shelfCounts(groups)).toEqual({ copies: 3, requestable: 1 })
  })
})
