import {
  filtersKey,
  isLibraryView,
  libraryBookHref,
  libraryHref,
  readLibraryAddress,
  writtenSort,
} from './library-address'

const read = (search: string) => readLibraryAddress(new URLSearchParams(search))

describe('readLibraryAddress', () => {
  it('an empty address is the own view without filters', () => {
    expect(read('')).toEqual({ view: 'own', filters: {}, valid: true })
  })

  it.each(['own', 'out', 'borrowed', 'archive'] as const)('?view=%s opens that view', (view) => {
    expect(read(`view=${view}`)).toEqual({ view, filters: {}, valid: true })
  })

  it('reads the filters in the own view', () => {
    expect(read('q=Шантарам&status=AVAILABLE&lang=uk')).toEqual({
      view: 'own',
      filters: { q: 'Шантарам', status: 'AVAILABLE', lang: 'uk' },
      valid: true,
    })
  })

  it('does not read the filters in the other views', () => {
    expect(read('view=out&q=Шантарам')).toEqual({ view: 'out', filters: {}, valid: true })
  })

  it('an unknown view falls back to the own view and is reported', () => {
    expect(read('view=bogus&q=Шантарам')).toEqual({ view: 'own', filters: {}, valid: false })
  })

  it('an unreadable filter drops all of them and is reported', () => {
    expect(read('q=Шантарам&status=NOT_A_STATUS')).toEqual({
      view: 'own',
      filters: {},
      valid: false,
    })
  })

  it('an empty filter value is unreadable too', () => {
    expect(read('q=').valid).toBe(false)
  })
})

describe('readLibraryAddress: the order (BS-135)', () => {
  it.each(['title', 'author'] as const)('?sort=%s is read in every view', (sort) => {
    expect(read(`sort=${sort}`)).toEqual({ view: 'own', filters: {}, sort, valid: true })
    expect(read(`view=archive&sort=${sort}`)).toEqual({
      view: 'archive',
      filters: {},
      sort,
      valid: true,
    })
  })

  it('an unknown order drops only the order: the view and the filters stay', () => {
    expect(read('q=Шантарам&sort=bogus')).toEqual({
      view: 'own',
      filters: { q: 'Шантарам' },
      valid: false,
    })
    expect(read('view=out&sort=bogus')).toEqual({ view: 'out', filters: {}, valid: false })
  })

  it('?sort=recent is the default spelt out, so it is corrected away', () => {
    expect(read('sort=recent')).toEqual({ view: 'own', filters: {}, valid: false })
  })

  it('an unreadable filter keeps a readable order', () => {
    expect(read('status=NOT_A_STATUS&sort=author')).toEqual({
      view: 'own',
      filters: {},
      sort: 'author',
      valid: false,
    })
  })
})

describe('writtenSort', () => {
  it('the default is not written; the others are', () => {
    expect(writtenSort('recent')).toBeUndefined()
    expect(writtenSort('title')).toBe('title')
    expect(writtenSort('author')).toBe('author')
  })
})

describe('libraryHref', () => {
  it('the own view without filters is the bare path', () => {
    expect(libraryHref({ view: 'own', filters: {} })).toBe('/library')
  })

  it.each(['out', 'borrowed', 'archive'] as const)('%s is ?view=%s', (view) => {
    expect(libraryHref({ view, filters: {} })).toBe(`/library?view=${view}`)
  })

  it('the own view carries its filters, and the other views never do', () => {
    expect(libraryHref({ view: 'own', filters: { q: 'Шантарам' } })).toBe(
      `/library?${new URLSearchParams({ q: 'Шантарам' }).toString()}`,
    )
    expect(libraryHref({ view: 'out', filters: { q: 'Шантарам' } })).toBe('/library?view=out')
  })

  it('the order follows the view and the filters, in every view', () => {
    expect(libraryHref({ view: 'own', filters: {}, sort: 'title' })).toBe('/library?sort=title')
    expect(libraryHref({ view: 'archive', filters: {}, sort: 'author' })).toBe(
      '/library?view=archive&sort=author',
    )
    expect(libraryHref({ view: 'own', filters: { q: 'абв' }, sort: 'author' })).toBe(
      `/library?${new URLSearchParams({ q: 'абв', sort: 'author' }).toString()}`,
    )
  })

  it('an address with an order reads back the same', () => {
    const address = { view: 'own', filters: { lang: 'uk' }, sort: 'author' } as const
    const href = libraryHref(address)

    expect(readLibraryAddress(new URLSearchParams(href.split('?')[1]))).toEqual({
      ...address,
      valid: true,
    })
  })

  it('what it writes is what readLibraryAddress reads back', () => {
    const address = { view: 'own', filters: { q: 'Шантарам', lang: 'uk' } } as const
    const href = libraryHref(address)
    const back = readLibraryAddress(new URLSearchParams(href.split('?')[1]))

    expect(back).toEqual({ ...address, valid: true })
  })
})

describe('filtersKey', () => {
  it('equal filters give equal keys, however the object was built', () => {
    expect(filtersKey({ q: 'a', lang: 'uk' })).toBe(filtersKey({ lang: 'uk', q: 'a' }))
    expect(filtersKey({})).toBe('')
  })
})

describe('isLibraryView', () => {
  it('accepts only the four views', () => {
    expect(isLibraryView('archive')).toBe(true)
    expect(isLibraryView('toString')).toBe(false)
    expect(isLibraryView('')).toBe(false)
  })
})

describe('libraryBookHref', () => {
  it('is the page of one copy, under /library', () => {
    expect(libraryBookHref('copy-1')).toBe('/library/copy-1')
  })

  it('escapes what would break the path', () => {
    expect(libraryBookHref('a/b c')).toBe('/library/a%2Fb%20c')
  })
})
