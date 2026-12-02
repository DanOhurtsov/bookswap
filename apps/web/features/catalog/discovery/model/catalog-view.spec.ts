import type { CatalogDiscoveryResult, NetworkOwner } from '@bookswap/shared'
import {
  booksWord,
  catalogBookView,
  emptyText,
  foundLabel,
  moreLabel,
  shownLabel,
} from './catalog-view'

function owner(id: string, relation: NetworkOwner['relation']): NetworkOwner {
  return {
    owner: { id, displayName: `Людина ${id}`, handle: id, avatarUrl: null },
    relation,
    availableCopies: 1,
    copies: [
      {
        id: `copy-${id}`,
        editionId: 'edition-1',
        translationId: null,
        status: 'AVAILABLE',
        expectedReturnAt: null,
        canRequest: relation === 'FRIEND',
      },
    ],
  }
}

const edition = {
  id: 'edition-1',
  workId: 'work-1',
  translationId: null,
  textKind: 'ORIGINAL' as const,
  publisher: null,
  year: null,
  isbn13: null,
  pageCount: null,
  coverUrl: null,
  format: null,
  lang: 'uk',
  translator: null,
  revision: 1,
}

function result(overrides: Partial<CatalogDiscoveryResult> = {}): CatalogDiscoveryResult {
  return {
    work: {
      id: 'work-1',
      title: 'Тигролови',
      origLang: 'uk',
      firstPubYear: 1944,
      description: null,
      createdAt: '2024-01-01T00:00:00.000Z',
      revision: 1,
    },
    authors: [{ id: 'a-1', name: 'Іван Багряний', nameLatin: null, role: 'AUTHOR', position: 0 }],
    editions: [edition],
    matchedOn: 'TITLE',
    locations: [owner('f-1', 'FRIEND')],
    ...overrides,
  }
}

describe('catalogBookView', () => {
  it('counts each friend once, never the viewer or a stranger', () => {
    const view = catalogBookView(
      result({
        locations: [
          owner('f-1', 'FRIEND'),
          owner('me', 'SELF'),
          owner('o-1', 'OTHER'),
          owner('f-2', 'FRIEND'),
        ],
      }),
    )

    expect(view.friendCount).toBe(2)
    expect(view.friendsLabel).toBe('У друзів: 2')
    expect(view.friends.map((friend) => friend.id)).toEqual(['f-1', 'f-2'])
  })

  it('says «Немає в друзів» when only the viewer or strangers have it', () => {
    const view = catalogBookView(result({ locations: [owner('me', 'SELF')] }))

    expect(view).toMatchObject({ friendCount: 0, friendsLabel: 'Немає в друзів', friends: [] })
  })

  it('draws at most three friends, while the count says all of them', () => {
    const view = catalogBookView(
      result({ locations: ['1', '2', '3', '4', '5'].map((id) => owner(id, 'FRIEND')) }),
    )

    expect(view.friends).toHaveLength(3)
    expect(view.friendsLabel).toBe('У друзів: 5')
  })

  it('names the editions the answer lists, and drops the line when it lists none', () => {
    const two = result({ editions: [edition, { ...edition, id: 'edition-2' }] })

    expect(catalogBookView(two).editionsLabel).toBe('Доступно видань: 2')
    expect(catalogBookView(result({ editions: [] })).editionsLabel).toBeUndefined()
  })

  it('joins the authors and the year, leaving out what is unknown', () => {
    expect(catalogBookView(result()).meta).toBe('Іван Багряний · 1944')

    const unknown = result({ authors: [], work: { ...result().work, firstPubYear: null } })

    expect(catalogBookView(unknown).meta).toBe('')
  })

  it('leads to the work and takes the first cover an edition has', () => {
    const view = catalogBookView(
      result({ editions: [edition, { ...edition, id: 'edition-2', coverUrl: 'https://x/c.jpg' }] }),
    )

    expect(view.href).toBe('/works/work-1')
    expect(view.coverUrl).toBe('https://x/c.jpg')
  })
})

describe('counts in words', () => {
  it.each([
    [1, 'книжка'],
    [2, 'книжки'],
    [4, 'книжки'],
    [5, 'книжок'],
    [11, 'книжок'],
    [12, 'книжок'],
    [21, 'книжка'],
    [22, 'книжки'],
    [111, 'книжок'],
  ])('%i — %s', (count, word) => {
    expect(booksWord(count)).toBe(word)
  })

  it('says the server total, how many are shown, and how many more a page brings', () => {
    expect(foundLabel(23)).toBe('Знайдено: 23 книжки')
    expect(shownLabel(12, 30)).toBe('Показано 12 з 30')
    expect(shownLabel(30, 30)).toBe('Показано всі 30 книжок')
    expect(moreLabel(12, 30, 12)).toBe('Показати ще 12')
    expect(moreLabel(24, 30, 12)).toBe('Показати ще 6')
  })
})

describe('emptyText', () => {
  it('names the text a search in the circle found nothing for', () => {
    expect(emptyText({ query: 'Маруся Чурай', page: 1, scope: 'CIRCLE' })).toBe(
      'Серед доступного в друзів нічого не знайдено за «Маруся Чурай».',
    )
  })

  it('keeps the sentences of the overview, of all users and of a page past the end', () => {
    expect(emptyText({ query: '', page: 1, scope: 'CIRCLE' })).toBe(
      'Серед ваших книжок і книжок друзів доступних примірників не знайшлося.',
    )
    expect(emptyText({ query: 'Жадан', page: 1, scope: 'ALL' })).toBe(
      'Серед доступних користувачам примірників нічого не знайшлося.',
    )
    expect(emptyText({ query: 'Жадан', page: 2, scope: 'CIRCLE' })).toBe(
      'На цій сторінці книжок немає.',
    )
  })
})
