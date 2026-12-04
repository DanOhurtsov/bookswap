import type { WishlistItem } from '@bookswap/shared'
import { sortWishlist, wishlistCountLabel, wishlistRowView } from './wishlist-view'

function item(workId: string, title: string, createdAt: string): WishlistItem {
  return {
    id: `item-${workId}`,
    workId,
    work: {
      id: workId,
      title,
      origLang: 'uk',
      firstPubYear: null,
      description: null,
      createdAt: '2024-01-01T00:00:00.000Z',
      revision: 1,
    },
    authors: [],
    createdAt,
  }
}

const amadoka = item('w-amadoka', 'Амадока', '2026-09-18T12:00:00.000Z')
const felix = item('w-felix', 'Felix Austria', '2026-10-02T12:00:00.000Z')
const dotsia = item('w-dotsia', 'Доця', '2026-09-11T12:00:00.000Z')
const depeche = item('w-depeche', 'депеш Мод', '2026-08-30T12:00:00.000Z')

describe('sortWishlist', () => {
  it('«Нещодавно додані» puts the latest wish first', () => {
    const sorted = sortWishlist([dotsia, amadoka, depeche, felix], 'recent')

    expect(sorted.map((one) => one.workId)).toEqual([
      'w-felix',
      'w-amadoka',
      'w-dotsia',
      'w-depeche',
    ])
  })

  it('«Назва А–Я» orders by the Ukrainian alphabet, case aside', () => {
    const sorted = sortWishlist([felix, dotsia, amadoka, depeche], 'title')

    expect(sorted.map((one) => one.work.title)).toEqual([
      'Амадока',
      'депеш Мод',
      'Доця',
      'Felix Austria',
    ])
  })

  it('returns a new array and leaves the one it was given as it was', () => {
    const items = [dotsia, felix]
    const sorted = sortWishlist(items, 'recent')

    expect(sorted).not.toBe(items)
    expect(items).toEqual([dotsia, felix])
  })

  it('keeps the order of wishes added at the same moment', () => {
    const first = item('w-1', 'Б', '2026-09-01T12:00:00.000Z')
    const second = item('w-2', 'А', '2026-09-01T12:00:00.000Z')

    expect(sortWishlist([first, second], 'recent').map((one) => one.workId)).toEqual(['w-1', 'w-2'])
  })
})

describe('wishlistCountLabel', () => {
  it.each([
    [0, '0 книжок у вішлісті'],
    [1, '1 книжка у вішлісті'],
    [3, '3 книжки у вішлісті'],
    [5, '5 книжок у вішлісті'],
    [11, '11 книжок у вішлісті'],
    [14, '14 книжок у вішлісті'],
    [21, '21 книжка у вішлісті'],
    [22, '22 книжки у вішлісті'],
  ])('%i → «%s»', (count, label) => {
    expect(wishlistCountLabel(count)).toBe(label)
  })
})

describe('wishlistRowView', () => {
  it('names the authors and the day the work was added, and leads to the work', () => {
    const row = wishlistRowView({
      ...felix,
      authors: [
        { id: 'a-1', name: 'Софія Андрухович', nameLatin: null, role: 'AUTHOR', position: 0 },
        { id: 'a-2', name: 'Остап Сливинський', nameLatin: null, role: 'EDITOR', position: 1 },
      ],
    })

    expect(row).toEqual({
      workId: 'w-felix',
      href: '/works/w-felix',
      title: 'Felix Austria',
      authors: 'Софія Андрухович, Остап Сливинський',
      meta: 'Софія Андрухович, Остап Сливинський · додано 02.10.26',
      removeLabel: 'Прибрати з вішліста: Felix Austria',
    })
  })

  it('a work without authors says only when it was added', () => {
    const row = wishlistRowView(dotsia)

    expect(row.authors).toBe('')
    expect(row.meta).toBe('додано 11.09.26')
  })
})
