/** @jest-environment jsdom */

import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'
import type { LibraryResponse } from '@bookswap/shared'
import { ApiRequestError } from '@/app/lib/api'
import { withQueryClient } from '@/app/lib/test-query-client'
import { chooseOption, searchAndChooseOption } from '@/components/Form/test-choose-option'
import { LibraryScreen } from './LibraryScreen'
import { setAddress, watchHistory } from '../own-library.test-helpers'

/**
 * BS-135: the toolbar of «Моя бібліотека» and the states of a shelf — the order in the address, grid
 * or list in the browser, «Показати ще» over the whole sorted shelf, the tab's count, a failed read,
 * an empty shelf against a search that found nothing, and the «Не вдома» shelf with guests.
 */
jest.mock('@/app/lib/api', () => {
  const actual = jest.requireActual<typeof import('@/app/lib/api')>('@/app/lib/api')

  return { ...actual, apiRequest: jest.fn() }
})

jest.mock('@/app/lib/use-session', () => ({
  useSession: () => ({
    state: { status: 'authenticated', user: { id: 'user-1' }, features: { guestLoans: true } },
    reload: jest.fn(),
    setUser: jest.fn(),
    setGuest: jest.fn(),
  }),
}))

jest.mock('next/navigation', () => ({
  usePathname: () => '/library',
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  useSearchParams: jest.requireActual<typeof import('../own-library.test-helpers')>(
    '../own-library.test-helpers',
  ).useAddressSearchParams,
}))

// The reading status asks its own API; `LibraryScreen.reading-status.spec.tsx` covers it.
jest.mock('@/features/reading-status/index.client', () => ({
  ShelfReadingStatus: () => null,
}))

const { apiRequest: mockApiRequest } = jest.requireMock<{ apiRequest: jest.Mock }>('@/app/lib/api')

const LAYOUT_KEY = 'bookswap.library.layout'

beforeAll(() => {
  window.PointerEvent ??= class PointerEvent extends MouseEvent {} as typeof window.PointerEvent
})

let unwatchHistory: () => void = () => undefined

beforeEach(() => {
  mockApiRequest.mockReset()
  unwatchHistory = watchHistory()
  setAddress()
  window.localStorage.clear()
})

afterEach(() => {
  unwatchHistory()
})

// --- Fixtures ----------------------------------------------------------------

type CopyOverrides = Record<string, unknown>

/** Book `index` of a shelf: its own work and edition; added on day `index`, so later is newer. */
function book(index: number, title: string, author: string | null, copy: CopyOverrides = {}) {
  const authors =
    author === null ? [] : [{ id: `author-${String(index)}`, name: author, role: 'AUTHOR' }]
  const copies = [
    {
      id: `copy-${String(index)}`,
      status: 'AVAILABLE',
      visibility: 'FRIENDS',
      condition: 'GOOD',
      note: null,
      acquiredAt: null,
      createdAt: new Date(Date.UTC(2026, 0, 1 + index)).toISOString(),
      isHome: true,
      holder: null,
      activeLoan: null,
      pendingRequestCount: 0,
      ...copy,
    },
  ]
  const home = copies.filter((one) => one.isHome).length

  return {
    work: { id: `work-${String(index)}`, title, origLang: null, firstPubYear: null, authors },
    edition: {
      id: `edition-${String(index)}`,
      workId: `work-${String(index)}`,
      translationId: null,
      publisher: null,
      year: null,
      isbn13: null,
      pageCount: null,
      coverUrl: null,
      format: null,
      translation: null,
    },
    authors,
    copies,
    counts: { total: copies.length, home, out: copies.length - home },
  }
}

const shelfOf = (...groups: ReturnType<typeof book>[]) => ({ groups }) as unknown as LibraryResponse

/**
 * Three books whose three orders all differ: by title Амадока, Безбатченко, Тигролови; the newest
 * first Безбатченко, Тигролови, Амадока; by author Тигролови («Іван…»), Амадока («Софія…»), then
 * Безбатченко, which has none. The API sends them by title, as it does.
 */
const THREE = shelfOf(
  book(2, 'Амадока', 'Софія Андрухович'),
  book(4, 'Безбатченко', null),
  book(3, 'Тигролови', 'Іван Багряний'),
)

/** 30 books named «Книга 00»…«Книга 29», by title; the newest is the last one. */
const THIRTY = shelfOf(
  ...Array.from({ length: 30 }, (_, index) =>
    book(index, `Книга ${String(index).padStart(2, '0')}`, 'Автор'),
  ),
)

function serve(routes: Record<string, () => unknown>): void {
  mockApiRequest.mockImplementation((path: string, options?: { method?: string }) => {
    const key = `${options?.method ?? 'GET'} ${path}`
    const route = routes[key]

    if (route === undefined) return Promise.reject(new Error(`unexpected request: ${key}`))

    return new Promise((resolve) => {
      resolve(route())
    })
  })
}

const sent = (): string[] =>
  mockApiRequest.mock.calls.map(
    ([path, options]: [string, { method?: string } | undefined]) =>
      `${options?.method ?? 'GET'} ${path}`,
  )

function renderShelf() {
  return render(withQueryClient(<LibraryScreen />))
}

/** The titles of the cards, in the order they are on screen. */
function cardTitles(): string[] {
  const list = document.querySelector<HTMLElement>('ul.shelf')

  if (list === null) return []

  return Array.from(list.querySelectorAll('.shelf-card__title'), (link) => link.textContent)
}

const resultLine = () => document.querySelector('.shelf-result')

// --- The order ---------------------------------------------------------------

describe('сортування', () => {
  it('за замовчуванням — «Нещодавно додані», найновіша книжка перша; адреса без sort', async () => {
    serve({ 'GET /me/library': () => THREE })

    renderShelf()

    await waitFor(() => {
      expect(cardTitles()).toEqual(['Безбатченко', 'Тигролови', 'Амадока'])
    })
    expect(screen.getByRole('combobox', { name: 'Сортування' })).toHaveTextContent(
      'Нещодавно додані',
    )
    expect(window.location.search).toBe('')
  })

  it('вибір порядку пише його в адресу записом в історії й не шле нових запитів; «назад» повертає попередній', async () => {
    serve({ 'GET /me/library': () => THREE })
    const entries = window.history.length

    renderShelf()
    await screen.findByRole('link', { name: 'Тигролови' })

    await chooseOption(userEvent, 'Сортування', 'Автор А–Я')

    expect(window.location.search).toBe('?sort=author')
    expect(window.history.length).toBe(entries + 1)
    // By the first author's name; a book without an author goes last.
    expect(cardTitles()).toEqual(['Тигролови', 'Амадока', 'Безбатченко'])

    await chooseOption(userEvent, 'Сортування', 'Назва А–Я')

    expect(window.location.search).toBe('?sort=title')
    expect(cardTitles()).toEqual(['Амадока', 'Безбатченко', 'Тигролови'])
    // The shelf is ordered in the browser: the API was asked once.
    expect(sent()).toEqual(['GET /me/library'])

    act(() => {
      window.history.back()
    })

    await waitFor(() => {
      expect(window.location.search).toBe('?sort=author')
    })
    expect(screen.getByRole('combobox', { name: 'Сортування' })).toHaveTextContent('Автор А–Я')
    expect(cardTitles()).toEqual(['Тигролови', 'Амадока', 'Безбатченко'])
  })

  it('пряме посилання з sort відкриває полицю в цьому порядку, і порядок переживає зміну вкладки', async () => {
    setAddress('?sort=title')
    serve({ 'GET /me/library': () => THREE, 'GET /me/library?archived=true': () => THREE })

    renderShelf()

    await waitFor(() => {
      expect(cardTitles()).toEqual(['Амадока', 'Безбатченко', 'Тигролови'])
    })

    await userEvent.click(screen.getByRole('tab', { name: 'Архів' }))

    expect(window.location.search).toBe('?view=archive&sort=title')
  })

  it('пошук зберігає вибраний порядок', async () => {
    setAddress('?sort=author')
    const filtered = `GET /me/library?${new URLSearchParams({ q: 'Тигр' }).toString()}`

    serve({ 'GET /me/library': () => THREE, [filtered]: () => THREE })

    renderShelf()
    await userEvent.type(await screen.findByLabelText('Назва або автор'), 'Тигр{Enter}')

    expect(window.location.search).toBe(`?q=${encodeURIComponent('Тигр')}&sort=author`)
  })

  it('«Чужі в мене» не пропонує «Нещодавно додані»: у чужого примірника немає дати', async () => {
    setAddress('?view=borrowed')
    serve({ 'GET /me/library/borrowed': () => ({ groups: [] }) })

    renderShelf()

    const sort = await screen.findByRole('combobox', { name: 'Сортування' })

    expect(sort).toHaveTextContent('Назва А–Я')
    await userEvent.click(sort)
    expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual([
      'Назва А–Я',
      'Автор А–Я',
    ])
  })
})

// --- Grid or list --------------------------------------------------------------

describe('сітка чи список', () => {
  it('та сама полиця, ті самі посилання: перемикач лише змінює вигляд і запам’ятовується в браузері', async () => {
    serve({ 'GET /me/library': () => THREE })

    const { unmount } = renderShelf()
    await screen.findByRole('link', { name: 'Тигролови' })

    const view = screen.getByRole('group', { name: 'Вигляд' })
    const grid = within(view).getByRole('button', { name: 'Сіткою' })
    const list = within(view).getByRole('button', { name: 'Списком' })

    expect(grid).toHaveAttribute('aria-pressed', 'true')
    expect(document.querySelector('ul.shelf')).toHaveClass('shelf--grid')
    const linksBefore = screen.getAllByRole('link', { name: /Амадока|Безбатченко|Тигролови/ })

    await userEvent.click(list)

    expect(list).toHaveAttribute('aria-pressed', 'true')
    expect(grid).toHaveAttribute('aria-pressed', 'false')
    expect(document.querySelector('ul.shelf')).toHaveClass('shelf--list')
    expect(
      screen
        .getAllByRole('link', { name: /Амадока|Безбатченко|Тигролови/ })
        .map((link) => link.getAttribute('href')),
    ).toEqual(linksBefore.map((link) => link.getAttribute('href')))
    expect(window.localStorage.getItem(LAYOUT_KEY)).toBe('list')
    // Not in the address: a shared link shows the books, drawn the way the reader likes.
    expect(window.location.search).toBe('')

    unmount()
    renderShelf()

    await screen.findByRole('link', { name: 'Тигролови' })
    expect(document.querySelector('ul.shelf')).toHaveClass('shelf--list')
  })

  it('без доступу до сховища вигляд усе одно перемикається', async () => {
    const getItem = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })

    try {
      serve({ 'GET /me/library': () => THREE })

      renderShelf()
      await screen.findByRole('link', { name: 'Тигролови' })
      await userEvent.click(screen.getByRole('button', { name: 'Списком' }))

      expect(document.querySelector('ul.shelf')).toHaveClass('shelf--list')
    } finally {
      getItem.mockRestore()
      setItem.mockRestore()
    }
  })
})

// --- «Показати ще» and the counts --------------------------------------------

describe('«Показати ще» і лічильники', () => {
  it('сортує всю полицю до того, як показати першу сторінку з 24', async () => {
    serve({ 'GET /me/library': () => THIRTY })

    renderShelf()

    // The API sent «Книга 29» last; «Нещодавно додані» puts it first.
    await waitFor(() => {
      expect(cardTitles()[0]).toBe('Книга 29')
    })
    expect(cardTitles()).toHaveLength(24)
    expect(resultLine()).toHaveTextContent('Показано 24 з 30 книжок')
    expect(screen.getByRole('button', { name: 'Показати ще 6' })).toBeInTheDocument()
  })

  it('«Показати ще» додає решту, переводить фокус на першу нову картку й зникає', async () => {
    serve({ 'GET /me/library': () => THIRTY })

    renderShelf()
    await userEvent.click(await screen.findByRole('button', { name: 'Показати ще 6' }))

    expect(cardTitles()).toHaveLength(30)
    expect(screen.getByRole('link', { name: 'Книга 05' })).toHaveFocus()
    expect(resultLine()).toHaveTextContent('30 книжок')
    expect(screen.queryByRole('button', { name: /Показати ще/ })).not.toBeInTheDocument()
    // Opening more asks nothing: the whole shelf is already read.
    expect(sent()).toEqual(['GET /me/library'])
  })

  it('інший порядок починає знову з першої сторінки', async () => {
    serve({ 'GET /me/library': () => THIRTY })

    renderShelf()
    await userEvent.click(await screen.findByRole('button', { name: 'Показати ще 6' }))
    await chooseOption(userEvent, 'Сортування', 'Назва А–Я')

    expect(cardTitles()).toHaveLength(24)
    expect(cardTitles()[0]).toBe('Книга 00')
  })

  it('лічильник — лише на відкритій вкладці, і лише поки фільтр не звужує полицю', async () => {
    const filtered = `GET /me/library?${new URLSearchParams({ q: 'Тигр' }).toString()}`

    serve({ 'GET /me/library': () => THREE, [filtered]: () => shelfOf(book(3, 'Тигролови', null)) })

    renderShelf()
    await screen.findByRole('link', { name: 'Тигролови' })

    const counts = () =>
      Array.from(document.querySelectorAll('.shelf-tabs__count'), (badge) => [
        badge.closest('[role="tab"]')?.firstChild?.textContent,
        badge.textContent,
      ])

    expect(counts()).toEqual([['Мої книжки', '3']])
    expect(resultLine()).toHaveTextContent('3 книжки')

    await userEvent.type(screen.getByLabelText('Назва або автор'), 'Тигр{Enter}')

    await waitFor(() => {
      expect(resultLine()).toHaveTextContent('Знайдено: 1 книжка')
    })
    expect(counts()).toEqual([])
  })
})

// --- Filters -----------------------------------------------------------------

describe('фільтри «Мої книжки»', () => {
  /** The `GET /me/library…` the shelf sends for these filters, in the order the client writes them. */
  const read = (filters: Record<string, string>) =>
    `GET /me/library?${new URLSearchParams(filters).toString()}`
  /** The address for these filters, in the order `libraryHref` writes them. */
  const at = (filters: Record<string, string>) => `?${new URLSearchParams(filters).toString()}`
  const field = () => screen.getByLabelText('Назва або автор')

  it('статус застосовується одразу з уже застосованим пошуком, а не з набраним; набране лишається в полі', async () => {
    setAddress(at({ q: 'Тигр' }))
    serve({
      [read({ q: 'Тигр' })]: () => THREE,
      [read({ status: 'AVAILABLE', q: 'Тигр' })]: () => THREE,
    })

    renderShelf()
    await userEvent.clear(await screen.findByLabelText('Назва або автор'))
    await userEvent.type(field(), 'Амадока')
    await chooseOption(userEvent, 'Статус', 'Вдома, вільна')

    expect(window.location.search).toBe(at({ status: 'AVAILABLE', q: 'Тигр' }))
    await waitFor(() => {
      expect(sent()).toEqual([read({ q: 'Тигр' }), read({ status: 'AVAILABLE', q: 'Тигр' })])
    })
    expect(field()).toHaveValue('Амадока')
    expect(screen.getByRole('combobox', { name: 'Статус' })).toHaveTextContent('Вдома, вільна')
  })

  it('мова застосовується одразу з уже застосованим пошуком, а не з набраним; набране лишається в полі', async () => {
    setAddress(at({ q: 'Тигр' }))
    serve({
      [read({ q: 'Тигр' })]: () => THREE,
      [read({ lang: 'uk', q: 'Тигр' })]: () => THREE,
    })

    renderShelf()
    await userEvent.clear(await screen.findByLabelText('Назва або автор'))
    await userEvent.type(field(), 'Амадока')
    await searchAndChooseOption(userEvent.setup(), 'Мова', 'укр', 'українська')

    expect(window.location.search).toBe(at({ lang: 'uk', q: 'Тигр' }))
    await waitFor(() => {
      expect(sent()).toEqual([read({ q: 'Тигр' }), read({ lang: 'uk', q: 'Тигр' })])
    })
    expect(field()).toHaveValue('Амадока')
  })

  it('однолітерна чернетка з помилкою не заважає змінити ні статус, ні мову', async () => {
    serve({
      'GET /me/library': () => THREE,
      [read({ status: 'AVAILABLE' })]: () => THREE,
      [read({ status: 'AVAILABLE', lang: 'uk' })]: () => THREE,
    })

    renderShelf()
    await userEvent.type(await screen.findByLabelText('Назва або автор'), 'а{Enter}')

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(field()).toHaveAttribute('aria-invalid', 'true')

    await chooseOption(userEvent, 'Статус', 'Вдома, вільна')

    expect(window.location.search).toBe(at({ status: 'AVAILABLE' }))

    await searchAndChooseOption(userEvent.setup(), 'Мова', 'укр', 'українська')

    expect(window.location.search).toBe(at({ status: 'AVAILABLE', lang: 'uk' }))
    await waitFor(() => {
      expect(sent()).toEqual([
        'GET /me/library',
        read({ status: 'AVAILABLE' }),
        read({ status: 'AVAILABLE', lang: 'uk' }),
      ])
    })
    // The draft and its error stay: they belong to the search, which was not submitted.
    expect(field()).toHaveValue('а')
    expect(field()).toHaveAttribute('aria-invalid', 'true')
  })

  it('Enter обрізає набране й застосовує його поруч зі статусом і порядком', async () => {
    setAddress(at({ status: 'AVAILABLE', sort: 'author' }))
    serve({
      [read({ status: 'AVAILABLE' })]: () => THREE,
      [read({ status: 'AVAILABLE', q: 'Амадока' })]: () => THREE,
    })

    renderShelf()
    await userEvent.type(await screen.findByLabelText('Назва або автор'), '  Амадока  {Enter}')

    expect(window.location.search).toBe(at({ status: 'AVAILABLE', q: 'Амадока', sort: 'author' }))
    await waitFor(() => {
      expect(sent().at(-1)).toBe(read({ status: 'AVAILABLE', q: 'Амадока' }))
    })
    expect(field()).toHaveValue('Амадока')
  })

  it('«×» очищає поле й одразу знімає пошук; статус, мова й порядок лишаються', async () => {
    setAddress(at({ status: 'AVAILABLE', lang: 'uk', q: 'Тигр', sort: 'title' }))
    serve({
      [read({ status: 'AVAILABLE', lang: 'uk', q: 'Тигр' })]: () => THREE,
      [read({ status: 'AVAILABLE', lang: 'uk' })]: () => THREE,
    })

    renderShelf()
    await userEvent.click(await screen.findByRole('button', { name: 'Очистити пошук' }))

    expect(field()).toHaveValue('')
    expect(field()).toHaveFocus()
    expect(window.location.search).toBe(at({ status: 'AVAILABLE', lang: 'uk', sort: 'title' }))
    await waitFor(() => {
      expect(sent().at(-1)).toBe(read({ status: 'AVAILABLE', lang: 'uk' }))
    })
    expect(screen.queryByRole('button', { name: 'Очистити пошук' })).not.toBeInTheDocument()
  })

  it('«×» лишається, поки пошук застосовано, навіть коли поле стерли вручну', async () => {
    setAddress(at({ q: 'Тигр' }))
    serve({ [read({ q: 'Тигр' })]: () => THREE, 'GET /me/library': () => THREE })

    renderShelf()
    await userEvent.clear(await screen.findByLabelText('Назва або автор'))
    await userEvent.click(screen.getByRole('button', { name: 'Очистити пошук' }))

    expect(window.location.search).toBe('')
  })

  it('пряме посилання відновлює і пошук, і фільтри', async () => {
    setAddress(at({ status: 'AVAILABLE', lang: 'uk', q: 'Тигр' }))
    serve({ [read({ status: 'AVAILABLE', lang: 'uk', q: 'Тигр' })]: () => THREE })

    renderShelf()

    expect(await screen.findByLabelText('Назва або автор')).toHaveValue('Тигр')
    expect(screen.getByRole('combobox', { name: 'Статус' })).toHaveTextContent('Вдома, вільна')
    expect(screen.getByRole('combobox', { name: 'Мова' })).toHaveTextContent('українська')
    expect(sent()).toEqual([read({ status: 'AVAILABLE', lang: 'uk', q: 'Тигр' })])
  })

  it('«назад» і «вперед» відновлюють застосовані пошук і фільтри з адреси', async () => {
    serve({
      'GET /me/library': () => THREE,
      [read({ q: 'Тигр' })]: () => THREE,
      [read({ status: 'AVAILABLE', q: 'Тигр' })]: () => THREE,
    })
    const status = () => screen.getByRole('combobox', { name: 'Статус' })

    renderShelf()
    await userEvent.type(await screen.findByLabelText('Назва або автор'), 'Тигр{Enter}')
    await chooseOption(userEvent, 'Статус', 'Вдома, вільна')

    expect(window.location.search).toBe(at({ status: 'AVAILABLE', q: 'Тигр' }))

    act(() => {
      window.history.back()
    })

    await waitFor(() => {
      expect(window.location.search).toBe(at({ q: 'Тигр' }))
    })
    expect(status()).toHaveTextContent('Будь-який статус')
    expect(field()).toHaveValue('Тигр')

    act(() => {
      window.history.back()
    })

    await waitFor(() => {
      expect(field()).toHaveValue('')
    })
    expect(window.location.search).toBe('')

    act(() => {
      window.history.forward()
    })

    await waitFor(() => {
      expect(field()).toHaveValue('Тигр')
    })

    act(() => {
      window.history.forward()
    })

    await waitFor(() => {
      expect(status()).toHaveTextContent('Вдома, вільна')
    })
    expect(field()).toHaveValue('Тигр')
    await waitFor(() => {
      expect(sent().at(-1)).toBe(read({ status: 'AVAILABLE', q: 'Тигр' }))
    })
  })
})

// --- States ------------------------------------------------------------------

describe('стани полиці', () => {
  it('нічого не знайдено — не порожня полиця: фільтри лишаються, і їх можна скинути', async () => {
    setAddress(`?q=${encodeURIComponent('Гаррі')}&sort=title`)
    const filtered = `GET /me/library?${new URLSearchParams({ q: 'Гаррі' }).toString()}`

    serve({ 'GET /me/library': () => THREE, [filtered]: () => shelfOf() })

    renderShelf()

    expect(await screen.findByRole('heading', { name: 'Нічого не знайдено' })).toBeInTheDocument()
    expect(
      screen.getByText(
        'Немає книжок за запитом «Гаррі». Перевірте написання або шукайте за автором.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Полиця порожня' })).not.toBeInTheDocument()
    expect(resultLine()).toHaveTextContent('Знайдено: 0 книжок')

    await userEvent.click(screen.getByRole('button', { name: 'Скинути пошук і фільтри' }))

    // The filters go; the order is how the person reads the shelf, so it stays.
    expect(window.location.search).toBe('?sort=title')
    expect(await screen.findByRole('link', { name: 'Тигролови' })).toBeInTheDocument()
  })

  it('«Скинути пошук і фільтри» без застосованого q: очищає набране поле, знімає статус і мову одним записом, лишає порядок', async () => {
    setAddress('?status=AVAILABLE&sort=title')
    serve({
      'GET /me/library?status=AVAILABLE': () => shelfOf(),
      'GET /me/library': () => THREE,
    })
    const entries = window.history.length

    renderShelf()
    await screen.findByRole('heading', { name: 'Нічого не знайдено' })
    // Typed, never submitted: the address has no q.
    await userEvent.type(screen.getByLabelText('Назва або автор'), 'Амадока')
    await userEvent.click(screen.getByRole('button', { name: 'Скинути пошук і фільтри' }))

    expect(screen.getByLabelText('Назва або автор')).toHaveValue('')
    expect(window.location.search).toBe('?sort=title')
    expect(window.history.length).toBe(entries + 1)
    expect(screen.getByRole('combobox', { name: 'Статус' })).toHaveTextContent('Будь-який статус')
    await waitFor(() => {
      expect(sent()).toEqual(['GET /me/library?status=AVAILABLE', 'GET /me/library'])
    })
    expect(await screen.findByRole('link', { name: 'Тигролови' })).toBeInTheDocument()
  })

  it('«Скинути пошук і фільтри» знімає й видиму помилку пошуку', async () => {
    setAddress('?lang=uk&sort=title')
    serve({ 'GET /me/library?lang=uk': () => shelfOf(), 'GET /me/library': () => THREE })

    renderShelf()
    await screen.findByRole('heading', { name: 'Нічого не знайдено' })
    await userEvent.type(screen.getByLabelText('Назва або автор'), 'а{Enter}')

    await waitFor(() => {
      expect(document.getElementById('filter-q-error')).not.toBeNull()
    })
    expect(screen.getByLabelText('Назва або автор')).toHaveAttribute('aria-invalid', 'true')

    await userEvent.click(screen.getByRole('button', { name: 'Скинути пошук і фільтри' }))

    expect(screen.getByLabelText('Назва або автор')).toHaveValue('')
    expect(screen.getByLabelText('Назва або автор')).not.toHaveAttribute('aria-invalid')
    expect(document.getElementById('filter-q-error')).toBeNull()
    expect(window.location.search).toBe('?sort=title')
    await waitFor(() => {
      expect(sent().at(-1)).toBe('GET /me/library')
    })
  })

  it('порожня «Мої книжки» веде до обох способів наповнити полицю', async () => {
    serve({ 'GET /me/library': () => shelfOf() })

    renderShelf()

    const heading = await screen.findByRole('heading', { name: 'Полиця порожня' })
    const notice = heading.parentElement as HTMLElement

    expect(within(notice).getByRole('link', { name: 'Додати книжку' })).toHaveAttribute(
      'href',
      '/catalog/new',
    )
    expect(within(notice).getByRole('link', { name: 'Імпорт із CSV' })).toHaveAttribute(
      'href',
      '/library/imports',
    )
    expect(screen.queryByRole('button', { name: /Показати ще/ })).not.toBeInTheDocument()
  })

  it('поки полиця вантажиться, панель зайнята, а кількості ще немає', async () => {
    serve({ 'GET /me/library': () => new Promise(() => undefined) })

    renderShelf()

    expect(await screen.findByRole('status')).toHaveTextContent('Завантажую полицю…')
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-busy', 'true')
    expect(resultLine()).toHaveTextContent('')
    expect(document.querySelector('.shelf-tabs__count')).toBeNull()
  })

  it('помилка читання: пояснення й «Спробувати ще раз», який сам нічого не повторює, доки не натиснуто', async () => {
    let fail = true

    serve({
      'GET /me/library': () => {
        if (fail) {
          throw new ApiRequestError(503, {
            code: 'INTERNAL_ERROR',
            message: 'Сервер не відповідає',
          })
        }

        return THREE
      },
    })

    renderShelf()

    const alert = await screen.findByRole('alert')

    expect(alert).toHaveTextContent('Не вдалося завантажити бібліотеку')
    expect(alert).toHaveTextContent('Сервер не відповідає')
    expect(sent()).toEqual(['GET /me/library'])

    fail = false
    await userEvent.click(within(alert).getByRole('button', { name: 'Спробувати ще раз' }))

    expect(await screen.findByRole('link', { name: 'Тигролови' })).toBeInTheDocument()
    expect(sent()).toEqual(['GET /me/library', 'GET /me/library'])
  })
})

// --- «Не вдома» --------------------------------------------------------------

describe('«Не вдома»', () => {
  it('показує й книжки в гостей: без імені, просто «Не вдома»; у друга — хто тримає', async () => {
    setAddress('?view=out')
    serve({
      'GET /me/library/out': () =>
        shelfOf(
          book(1, 'Амадока', null, {
            status: 'LENT_OUT',
            isHome: false,
            holder: { id: 'user-2', displayName: 'Марко' },
          }),
          // A guest loan: the owner's projection has neither a holder nor a loan for it.
          book(2, 'Тигролови', null, { status: 'LENT_OUT', isHome: false }),
        ),
    })

    renderShelf()

    expect(await screen.findByRole('tab', { name: 'Не вдома' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    const card = (title: string) =>
      screen.getByRole('link', { name: title }).closest('li') as HTMLElement

    await screen.findByRole('link', { name: 'Тигролови' })
    expect(within(card('Амадока')).getByText('Тримає: Марко')).toBeInTheDocument()
    expect(within(card('Тигролови')).getByText('Не вдома')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Тигролови' })).toHaveAttribute(
      'href',
      '/library/copy-2',
    )
  })
})
