/** @jest-environment jsdom */

import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'
import type { Work, WorkAuthor } from '@bookswap/shared'
import { chooseOption } from '@/components/Form/test-choose-option'
import { NAVBAR_LINKS_AUTH, NAVBAR_PROFILE_LINKS } from '@/constants/navigation'
import { currentLibrarySection } from '@/features/library/sections'
import WishlistPage from './page'

/**
 * Конкурентний прохід над §6.5/§8 (Етап 7f): доводить реальне wiring на
 * сторінці вішлиста з ДВОМА різними рядками — не лише чисту функцію чи
 * ізольований хук, а справжній клік по двох кнопках, справжній `useWishlist`,
 * справжній рендер.
 */

jest.mock('@/app/lib/api', () => {
  const actual = jest.requireActual<typeof import('@/app/lib/api')>('@/app/lib/api')

  return { ...actual, apiRequest: jest.fn() }
})

jest.mock('@/app/lib/use-session', () => ({
  useSession: () => ({
    state: { status: 'authenticated', user: { id: 'me', name: 'Тест', email: 't@example.com' } },
    reload: jest.fn(),
    setUser: jest.fn(),
  }),
}))

jest.mock('next/navigation', () => ({
  usePathname: () => '/wishlist',
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}))

const { apiRequest: mockApiRequest } = jest.requireMock<{ apiRequest: jest.Mock }>('@/app/lib/api')

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (error: unknown) => void
}

function createDeferred<T = void>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void

  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })

  return { promise, resolve, reject }
}

function work(id: string, title: string): Work {
  return {
    id,
    title,
    origLang: 'uk',
    firstPubYear: null,
    description: null,
    createdAt: '2024-01-01T00:00:00.000Z',
    revision: 1,
  }
}

const authors: WorkAuthor[] = [
  { id: 'author-1', name: 'Автор', nameLatin: null, role: 'AUTHOR', position: 0 },
]

const workA = work('work-a', 'Твір А')
const workB = work('work-b', 'Твір Б')

function wish(id: string, title: string, createdAt: string) {
  return { id: `item-${id}`, workId: id, work: work(id, title), authors, createdAt }
}

/** `GET /me/wishlist` answers with `items`; any other request is a failure of the test. */
function serveWishlist(items: ReturnType<typeof wish>[]): void {
  mockApiRequest.mockImplementation(
    async (path: string, options: { method?: string } = {}): Promise<unknown> => {
      const method = options.method ?? 'GET'

      if (path === '/me/wishlist' && method === 'GET') return { items: [...items] }

      throw new Error(`Немає фейкової відповіді для ${path} ${method}`)
    },
  )
}

/** The works' titles in the order the rows show them. */
function rowTitles(): string[] {
  return screen
    .getAllByRole('listitem')
    .map((row) => within(row).getAllByRole('link')[0]?.textContent ?? '')
}

beforeEach(() => {
  mockApiRequest.mockReset()
})

it('паралельне «Прибрати» на двох різних рядках: успіх одного не воскрешає провал іншого', async () => {
  const user = userEvent.setup()
  const items = [
    { id: 'item-a', workId: workA.id, work: workA, authors, createdAt: '2024-01-01T00:00:00.000Z' },
    { id: 'item-b', workId: workB.id, work: workB, authors, createdAt: '2024-01-01T00:00:00.000Z' },
  ]
  const deferredByWorkId = new Map<string, Deferred<void>>()

  mockApiRequest.mockImplementation(
    async (path: string, options: { method?: string } = {}): Promise<unknown> => {
      const method = options.method ?? 'GET'

      if (path === '/me/wishlist' && method === 'GET') return { items: [...items] }

      const match = /^\/me\/wishlist\/(.+)$/.exec(path)

      if (match && method === 'DELETE') {
        const workId = decodeURIComponent(match[1] ?? '')
        const deferred = createDeferred<void>()

        deferredByWorkId.set(workId, deferred)
        await deferred.promise

        return undefined
      }

      throw new Error(`Немає фейкової відповіді для ${path} ${method}`)
    },
  )

  render(<WishlistPage />)

  await screen.findByText('Твір А')
  await screen.findByText('Твір Б')

  const rowA = screen.getByText('Твір А').closest('li')
  const rowB = screen.getByText('Твір Б').closest('li')

  if (rowA === null || rowB === null) throw new Error('рядки вішлиста не знайдено')

  await user.click(within(rowA).getByRole('button', { name: 'Прибрати' }))
  await user.click(within(rowB).getByRole('button', { name: 'Прибрати' }))

  // Обидва рядки оптимістично зникають одразу, до відповіді сервера.
  await waitFor(() => {
    expect(screen.queryByText('Твір А')).not.toBeInTheDocument()
    expect(screen.queryByText('Твір Б')).not.toBeInTheDocument()
  })

  // B успішний.
  items.splice(
    items.findIndex((item) => item.workId === workB.id),
    1,
  )
  deferredByWorkId.get(workB.id)?.resolve()

  // A провалюється.
  deferredByWorkId.get(workA.id)?.reject(new Error('boom'))

  // A повертається (відкат ЛИШЕ своєї операції), B успішно видалений не воскресає.
  await screen.findByText('Твір А')
  expect(screen.queryByText('Твір Б')).not.toBeInTheDocument()
})

it('page is a section of «Моя бібліотека», not an entry of the header or the profile menu', () => {
  expect(currentLibrarySection('/wishlist')).toEqual({ href: '/wishlist', label: 'Вішлист' })
  expect(NAVBAR_LINKS_AUTH.map((link) => link.href)).toContain('/library')
  expect(NAVBAR_LINKS_AUTH.map((link) => link.href)).not.toContain('/wishlist')
  expect(NAVBAR_PROFILE_LINKS.map((link) => link.href)).not.toContain('/wishlist')
})

describe('компонування і сортування (canvas «Wishlist Page upd»)', () => {
  const amadoka = wish('w-amadoka', 'Амадока', '2026-09-18T12:00:00.000Z')
  const felix = wish('w-felix', 'Felix Austria', '2026-10-02T12:00:00.000Z')
  const dotsia = wish('w-dotsia', 'Доця', '2026-09-11T12:00:00.000Z')

  it('keeps the library frame and its section navigation, with «Вішлист» current', async () => {
    serveWishlist([amadoka])

    render(<WishlistPage />)

    expect(screen.getByRole('heading', { level: 1, name: 'Моя бібліотека' })).toBeInTheDocument()
    const sections = screen.getByRole('navigation', { name: 'Розділи бібліотеки' })

    expect(within(sections).getByRole('link', { name: 'Вішлист' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await screen.findByText('Амадока')
  })

  it('«Додати у вішліст» beside the title leads to the catalog', async () => {
    serveWishlist([amadoka])

    render(<WishlistPage />)

    expect(screen.getByRole('link', { name: 'Додати у вішліст' })).toHaveAttribute(
      'href',
      '/catalog',
    )
    await screen.findByText('Амадока')
  })

  it('counts the works and shows the newest wish first by default', async () => {
    serveWishlist([dotsia, amadoka, felix])

    render(<WishlistPage />)

    expect(await screen.findByText('3 книжки у вішлісті')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Сортування' })).toHaveTextContent(
      'Нещодавно додані',
    )
    expect(rowTitles()).toEqual(['Felix Austria', 'Амадока', 'Доця'])
  })

  it('«Назва А–Я» reorders the list in the browser and back, without asking the API again', async () => {
    const user = userEvent.setup()

    serveWishlist([dotsia, amadoka, felix])

    render(<WishlistPage />)

    await screen.findByText('Амадока')
    await chooseOption(user, 'Сортування', 'Назва А–Я')

    expect(rowTitles()).toEqual(['Амадока', 'Доця', 'Felix Austria'])

    await chooseOption(user, 'Сортування', 'Нещодавно додані')

    expect(rowTitles()).toEqual(['Felix Austria', 'Амадока', 'Доця'])
    expect(mockApiRequest).toHaveBeenCalledTimes(1)
  })

  it('offers exactly the two orders the wishlist contract can serve', async () => {
    const user = userEvent.setup()

    serveWishlist([amadoka])

    render(<WishlistPage />)

    await user.click(await screen.findByRole('combobox', { name: 'Сортування' }))

    expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual([
      'Нещодавно додані',
      'Назва А–Я',
    ])
  })
})
