import {
  ARCHIVED_PLACE,
  EMPTY_SHELVES,
  SHELF_PAGE_SIZE,
  borrowedCopyPlace,
  editionSummary,
  effectiveSort,
  groupPlace,
  isFiltered,
  noResultsText,
  ownCopyPlace,
  pluralBooks,
  sortGroups,
  sortsFor,
  toShelfListView,
  type SortableGroup,
} from './shelf-view'

const person = (displayName: string) => ({
  id: `user-${displayName}`,
  displayName,
  handle: displayName,
  avatarUrl: null,
})

type TestGroup = SortableGroup & { work: { title: string } }

function group(
  title: string,
  { author, added }: { author?: string; added?: string[] } = {},
): TestGroup {
  return {
    edition: { id: `edition-${title}` },
    work: { title },
    authors: author === undefined ? [] : [{ name: author }],
    copies: (added ?? ['2026-01-01T00:00:00.000Z']).map((createdAt) => ({ createdAt })),
  }
}

const titles = (groups: readonly TestGroup[]) => groups.map((one) => one.work.title)

describe('sortsFor / effectiveSort', () => {
  it('every own view offers the three orders; borrowed copies have no date to order by', () => {
    for (const view of ['own', 'out', 'archive'] as const) {
      expect(sortsFor(view)).toEqual(['recent', 'title', 'author'])
    }
    expect(sortsFor('borrowed')).toEqual(['title', 'author'])
  })

  it('an order the view cannot offer falls back to the title', () => {
    expect(effectiveSort('borrowed', 'recent')).toBe('title')
    expect(effectiveSort('borrowed', 'author')).toBe('author')
    expect(effectiveSort('own', 'recent')).toBe('recent')
  })
})

describe('sortGroups', () => {
  const shelf = [
    group('Тигролови', { author: 'Іван Багряний', added: ['2026-03-01T00:00:00.000Z'] }),
    group('Амадока', { author: 'Софія Андрухович', added: ['2026-01-01T00:00:00.000Z'] }),
    group('Безбатченко', { added: ['2026-02-01T00:00:00.000Z'] }),
    group('Ґердан', { author: 'Іван Багряний', added: ['2026-02-01T00:00:00.000Z'] }),
  ]

  it('«Назва А–Я» follows the Ukrainian alphabet (Ґ after Г, not at the end)', () => {
    expect(titles(sortGroups(shelf, 'title'))).toEqual([
      'Амадока',
      'Безбатченко',
      'Ґердан',
      'Тигролови',
    ])
  })

  it('«Нещодавно додані» puts the newest first, ties by title', () => {
    expect(titles(sortGroups(shelf, 'recent'))).toEqual([
      'Тигролови',
      'Безбатченко',
      'Ґердан',
      'Амадока',
    ])
  })

  it('a card is as new as its newest copy: adding a copy brings the edition up', () => {
    const older = group('Амадока', {
      added: ['2025-01-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'],
    })
    const newer = group('Тигролови', { added: ['2026-03-01T00:00:00.000Z'] })

    expect(titles(sortGroups([newer, older], 'recent'))).toEqual(['Амадока', 'Тигролови'])
  })

  it('«Автор А–Я» by the first author, ties by title; a book without an author goes last', () => {
    expect(titles(sortGroups(shelf, 'author'))).toEqual([
      'Ґердан',
      'Тигролови',
      'Амадока',
      'Безбатченко',
    ])
  })

  it('does not change the list it was given', () => {
    const before = titles(shelf)

    sortGroups(shelf, 'title')

    expect(titles(shelf)).toEqual(before)
  })
})

describe('ownCopyPlace', () => {
  const copy = {
    isHome: true,
    status: 'AVAILABLE',
    holder: null,
    activeLoan: null,
    pendingRequestCount: 0,
  } as const

  it('a free copy at home', () => {
    expect(ownCopyPlace(copy)).toEqual({ text: 'Вдома', tone: 'home' })
  })

  it('away comes first and names who holds it, without declining the name', () => {
    expect(
      ownCopyPlace({ ...copy, isHome: false, status: 'LENT_OUT', holder: person('Марко') }),
    ).toEqual({ text: 'Тримає: Марко', tone: 'out' })
  })

  it('away with a guest: the owner projection has no name for them, so only «Не вдома»', () => {
    expect(ownCopyPlace({ ...copy, isHome: false, status: 'LENT_OUT', holder: null })).toEqual({
      text: 'Не вдома',
      tone: 'out',
    })
  })

  it('reserved: with whom, when the loan says it', () => {
    expect(
      ownCopyPlace({
        ...copy,
        status: 'RESERVED',
        activeLoan: { id: 'loan-1', status: 'APPROVED', counterpart: person('Віра') },
      } as Parameters<typeof ownCopyPlace>[0]),
    ).toEqual({ text: 'Домовлено: Віра', tone: 'out' })
    expect(ownCopyPlace({ ...copy, status: 'RESERVED' })).toEqual({
      text: 'Домовлено про передачу',
      tone: 'out',
    })
  })

  it('temporarily not lent', () => {
    expect(ownCopyPlace({ ...copy, status: 'UNAVAILABLE' })).toEqual({
      text: 'Тимчасово не даю',
      tone: 'muted',
    })
  })

  it('requests waiting on a copy at home: one, or how many', () => {
    expect(ownCopyPlace({ ...copy, pendingRequestCount: 1 })).toEqual({
      text: 'Вдома · є запит',
      tone: 'requested',
    })
    expect(ownCopyPlace({ ...copy, pendingRequestCount: 3 })).toEqual({
      text: 'Вдома · запитів: 3',
      tone: 'requested',
    })
  })
})

describe('the other places', () => {
  it('an archived copy says only that it is archived', () => {
    expect(ARCHIVED_PLACE).toEqual({ text: 'В архіві', tone: 'muted' })
  })

  it('a borrowed copy names its owner', () => {
    expect(borrowedCopyPlace({ owner: person('Оксана') } as never)).toEqual({
      text: 'Власник: Оксана',
      tone: 'out',
    })
  })
})

describe('groupPlace', () => {
  const home = { text: 'Вдома', tone: 'home' } as const
  const away = { text: 'Тримає: Марко', tone: 'out' } as const

  it('one copy, or several in one place: that place, once', () => {
    expect(groupPlace([away], { home: 0, out: 1 })).toBe(away)
    expect(groupPlace([home, home], { home: 2, out: 0 })).toBe(home)
  })

  it('copies in different places: how many are home and how many away', () => {
    expect(groupPlace([home, away], { home: 1, out: 1 })).toEqual({
      text: '1 вдома · 1 не вдома',
      tone: 'home',
    })
    expect(groupPlace([away, { text: 'Не вдома', tone: 'out' }], { home: 0, out: 2 })).toEqual({
      text: '0 вдома · 2 не вдома',
      tone: 'out',
    })
  })
})

describe('editionSummary', () => {
  it('publisher and year, whichever of them is known', () => {
    expect(editionSummary({ publisher: 'Старий Лев', year: 2019 })).toBe('Старий Лев · 2019')
    expect(editionSummary({ publisher: null, year: 2019 })).toBe('2019')
    expect(editionSummary({ publisher: '', year: null })).toBe('')
  })
})

describe('pluralBooks', () => {
  it.each([
    [0, '0 книжок'],
    [1, '1 книжка'],
    [3, '3 книжки'],
    [5, '5 книжок'],
    [11, '11 книжок'],
    [12, '12 книжок'],
    [21, '21 книжка'],
    [24, '24 книжки'],
    [111, '111 книжок'],
  ])('%i → «%s»', (count, text) => {
    expect(pluralBooks(count)).toBe(text)
  })
})

describe('toShelfListView', () => {
  // 30 cards; the newest is the one that comes last by title.
  const shelf = Array.from({ length: 30 }, (_, index) =>
    group(`Книга ${String(index).padStart(2, '0')}`, {
      added: [new Date(Date.UTC(2026, 0, 1 + index)).toISOString()],
    }),
  )

  it('sorts the whole shelf before it slices the first page', () => {
    const view = toShelfListView({
      groups: shelf,
      sort: 'recent',
      filtered: false,
      limit: SHELF_PAGE_SIZE,
    })

    expect(view.shown).toHaveLength(24)
    // The newest card is on the first page although the API sent it last.
    expect(view.shown[0]?.work.title).toBe('Книга 29')
    expect(view.total).toBe(30)
    expect(view.nextPage).toBe(6)
    expect(view.resultLabel).toBe('Показано 24 з 30 книжок')
    expect(view.empty).toBeNull()
    expect(view.tabCount).toBe(30)
  })

  it('opens the rest with «Показати ще»; nothing more is offered once everything is shown', () => {
    const view = toShelfListView({ groups: shelf, sort: 'title', filtered: false, limit: 48 })

    expect(view.shown).toHaveLength(30)
    expect(view.nextPage).toBe(0)
    expect(view.resultLabel).toBe('30 книжок')
  })

  it('a filtered list says what was found, and is not the tab count', () => {
    const view = toShelfListView({
      groups: shelf.slice(0, 3),
      sort: 'title',
      filtered: true,
      limit: SHELF_PAGE_SIZE,
    })

    expect(view.resultLabel).toBe('Знайдено: 3 книжки')
    expect(view.tabCount).toBeUndefined()
  })

  it('an empty shelf and a search that found nothing are different states', () => {
    expect(
      toShelfListView({ groups: [], sort: 'title', filtered: false, limit: SHELF_PAGE_SIZE }).empty,
    ).toBe('shelf')
    expect(
      toShelfListView({ groups: [], sort: 'title', filtered: true, limit: SHELF_PAGE_SIZE }).empty,
    ).toBe('results')
  })
})

describe('filters', () => {
  it('any of the three narrows the shelf', () => {
    expect(isFiltered({})).toBe(false)
    expect(isFiltered({ q: 'а' })).toBe(true)
    expect(isFiltered({ status: 'AVAILABLE' })).toBe(true)
    expect(isFiltered({ lang: 'uk' })).toBe(true)
  })

  it('«Нічого не знайдено» repeats the search, or speaks of the filters when there is none', () => {
    expect(noResultsText({ q: 'Гаррі' })).toBe(
      'Немає книжок за запитом «Гаррі». Перевірте написання або шукайте за автором.',
    )
    expect(noResultsText({ status: 'AVAILABLE' })).toBe('Немає книжок із вибраними фільтрами.')
  })

  it('every view has its own empty shelf, and only «Мої книжки» speaks of the CSV import', () => {
    const views = ['own', 'out', 'borrowed', 'archive'] as const

    expect(new Set(views.map((view) => EMPTY_SHELVES[view].title)).size).toBe(4)
    expect(views.filter((view) => EMPTY_SHELVES[view].text.includes('CSV'))).toEqual(['own'])
  })
})
