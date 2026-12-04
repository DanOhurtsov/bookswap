/** @jest-environment jsdom */

import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'
import type { Work, WorkAuthor } from '@bookswap/shared'
import { ApiRequestError } from '@/app/lib/api'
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

const SIGNED_IN = {
  status: 'authenticated',
  user: { id: 'me', name: 'Тест', email: 't@example.com' },
} as const

let mockSessionState: { status: string } = SIGNED_IN

jest.mock('@/app/lib/use-session', () => ({
  useSession: () => ({ state: mockSessionState, reload: jest.fn(), setUser: jest.fn() }),
}))

const mockReplace = jest.fn()

jest.mock('next/navigation', () => ({
  usePathname: () => '/wishlist',
  useRouter: () => ({ push: jest.fn(), replace: mockReplace }),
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

const HEART_NAME = /^Прибрати з вішліста: /

/** The works' titles in the order the rows show them, read from the hearts' names. */
function rowTitles(): string[] {
  return screen
    .getAllByRole('button', { name: HEART_NAME })
    .map((heart) => (heart.getAttribute('aria-label') ?? '').replace(HEART_NAME, ''))
}

beforeEach(() => {
  mockApiRequest.mockReset()
  mockReplace.mockReset()
  mockSessionState = SIGNED_IN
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

  await screen.findByRole('link', { name: 'Твір А' })
  await screen.findByRole('link', { name: 'Твір Б' })

  const rowA = screen.getByRole('link', { name: 'Твір А' }).closest('li')
  const rowB = screen.getByRole('link', { name: 'Твір Б' }).closest('li')

  if (rowA === null || rowB === null) throw new Error('рядки вішлиста не знайдено')

  await user.click(within(rowA).getByRole('button', { name: 'Прибрати з вішліста: Твір А' }))
  await user.click(within(rowB).getByRole('button', { name: 'Прибрати з вішліста: Твір Б' }))

  // Обидва рядки оптимістично зникають одразу, до відповіді сервера.
  await waitFor(() => {
    expect(screen.queryByRole('link', { name: 'Твір А' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Твір Б' })).not.toBeInTheDocument()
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
  await screen.findByRole('link', { name: 'Твір А' })
  expect(screen.queryByRole('link', { name: 'Твір Б' })).not.toBeInTheDocument()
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
    await screen.findByRole('link', { name: 'Амадока' })
  })

  it('«Додати у вішліст» beside the title leads to the catalog', async () => {
    serveWishlist([amadoka])

    render(<WishlistPage />)

    expect(screen.getByRole('link', { name: 'Додати у вішліст' })).toHaveAttribute(
      'href',
      '/catalog',
    )
    await screen.findByRole('link', { name: 'Амадока' })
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

    await screen.findByRole('link', { name: 'Амадока' })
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

describe('рядки і прибирання (canvas «Рядок вішліста»)', () => {
  const amadoka = wish('w-amadoka', 'Амадока', '2026-09-18T12:00:00.000Z')
  const felix = wish('w-felix', 'Felix Austria', '2026-10-02T12:00:00.000Z')
  const dotsia = wish('w-dotsia', 'Доця', '2026-09-11T12:00:00.000Z')

  /** Serves the list and answers every DELETE at once, taking the work off what the next GET returns. */
  function serveRemovable(items: ReturnType<typeof wish>[]): void {
    mockApiRequest.mockImplementation(
      async (path: string, options: { method?: string } = {}): Promise<unknown> => {
        const method = options.method ?? 'GET'

        if (path === '/me/wishlist' && method === 'GET') return { items: [...items] }

        const match = /^\/me\/wishlist\/(.+)$/.exec(path)

        if (match && method === 'DELETE') {
          const workId = decodeURIComponent(match[1] ?? '')

          items.splice(
            items.findIndex((item) => item.workId === workId),
            1,
          )

          return undefined
        }

        throw new Error(`Немає фейкової відповіді для ${path} ${method}`)
      },
    )
  }

  function deletes(): string[] {
    return mockApiRequest.mock.calls
      .filter(([, options]) => (options as { method?: string } | undefined)?.method === 'DELETE')
      .map(([path]) => String(path))
  }

  it('a row is one link to the work: the title names it, the authors and the day describe it', async () => {
    serveWishlist([felix])

    render(<WishlistPage />)

    const link = await screen.findByRole('link', { name: 'Felix Austria' })

    expect(link).toHaveAttribute('href', '/works/w-felix')
    expect(link).toHaveAccessibleDescription('Автор · додано 02.10.26')
    // The wishlist contract carries no cover URL: the cover is the one drawn from the title.
    expect(link.querySelector('[data-slot="drawn-cover"]')).toHaveAttribute('aria-hidden', 'true')
    expect(link.querySelector('img')).toBeNull()
  })

  it('the heart is its own button, named after the work, and takes it off the list at once', async () => {
    const user = userEvent.setup()

    serveRemovable([felix, amadoka])

    render(<WishlistPage />)

    await user.click(
      await screen.findByRole('button', { name: 'Прибрати з вішліста: Felix Austria' }),
    )

    expect(screen.queryByRole('link', { name: 'Felix Austria' })).not.toBeInTheDocument()
    await waitFor(() => {
      expect(deletes()).toEqual(['/me/wishlist/w-felix'])
    })
    expect(screen.getByRole('link', { name: 'Амадока' })).toBeInTheDocument()
  })

  it("the focus goes to the heart that took the removed row's place, then to the previous one, then to the empty state", async () => {
    const user = userEvent.setup()

    serveRemovable([felix, amadoka, dotsia])

    render(<WishlistPage />)

    // Newest first: Felix Austria, Амадока, Доця. The keyboard removes the middle one.
    ;(await screen.findByRole('button', { name: 'Прибрати з вішліста: Амадока' })).focus()
    await user.keyboard('{Enter}')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Прибрати з вішліста: Доця' })).toHaveFocus()
    })

    // The last row: the focus steps back to the one before it.
    await user.keyboard('{Enter}')

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Прибрати з вішліста: Felix Austria' }),
      ).toHaveFocus()
    })

    // Nothing left: the focus lands on the empty state, not on the page.
    await user.keyboard('{Enter}')

    await waitFor(() => {
      expect(screen.queryAllByRole('button', { name: HEART_NAME })).toHaveLength(0)
    })
    expect(screen.getByRole('heading', { name: 'Вішліст порожній' })).toHaveFocus()
    expect(deletes()).toEqual([
      '/me/wishlist/w-amadoka',
      '/me/wishlist/w-dotsia',
      '/me/wishlist/w-felix',
    ])
  })

  it('a double click on a heart removes that one work, not the next one that moved under the pointer', async () => {
    const user = userEvent.setup()

    serveRemovable([felix, amadoka])

    render(<WishlistPage />)

    await user.dblClick(
      await screen.findByRole('button', { name: 'Прибрати з вішліста: Felix Austria' }),
    )

    await waitFor(() => {
      expect(deletes()).toEqual(['/me/wishlist/w-felix'])
    })
    expect(screen.getByRole('link', { name: 'Амадока' })).toBeInTheDocument()
  })

  it('a removal that fails brings the row back and says why', async () => {
    const user = userEvent.setup()

    mockApiRequest.mockImplementation(
      async (_path: string, options: { method?: string } = {}): Promise<unknown> => {
        if ((options.method ?? 'GET') === 'GET') return { items: [felix] }

        throw new ApiRequestError(500, { code: 'INTERNAL_ERROR', message: 'Сервер недоступний' })
      },
    )

    render(<WishlistPage />)

    await user.click(
      await screen.findByRole('button', { name: 'Прибрати з вішліста: Felix Austria' }),
    )

    expect(await screen.findByRole('link', { name: 'Felix Austria' })).toBeInTheDocument()
    expect(await screen.findByText(/Сервер недоступний/)).toBeInTheDocument()
  })
})

describe('стани: завантаження, помилка, порожньо, фонове оновлення (canvas «Вішліст — стани»)', () => {
  const amadoka = wish('w-amadoka', 'Амадока', '2026-09-18T12:00:00.000Z')
  const felix = wish('w-felix', 'Felix Austria', '2026-10-02T12:00:00.000Z')

  const failure = new ApiRequestError(500, {
    code: 'INTERNAL_ERROR',
    message: 'Сервер недоступний',
  })

  it('the first read shows a skeleton, not rows and not the order', () => {
    mockApiRequest.mockImplementation(() => new Promise(() => undefined))

    render(<WishlistPage />)

    expect(screen.getByRole('status')).toHaveTextContent('Завантажую вішліст…')
    expect(screen.queryByRole('button', { name: HEART_NAME })).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Сортування' })).not.toBeInTheDocument()
  })

  it('a first read that fails offers a retry, which reads the list again through the same request', async () => {
    const user = userEvent.setup()
    let fail = true

    mockApiRequest.mockImplementation(async (): Promise<unknown> => {
      if (fail) throw failure

      return { items: [felix] }
    })

    render(<WishlistPage />)

    const alert = await screen.findByRole('alert')

    expect(alert).toHaveTextContent('Не вдалося завантажити вішліст')
    expect(alert).toHaveTextContent('Сервер недоступний')

    fail = false
    await user.click(within(alert).getByRole('button', { name: 'Спробувати ще раз' }))

    expect(await screen.findByRole('link', { name: 'Felix Austria' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(mockApiRequest.mock.calls.map(([path]) => String(path))).toEqual([
      '/me/wishlist',
      '/me/wishlist',
    ])
  })

  it('an empty wishlist says so and leads to the catalog', async () => {
    serveWishlist([])

    render(<WishlistPage />)

    expect(
      await screen.findByRole('heading', { level: 3, name: 'Вішліст порожній' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Перейти до каталогу' })).toHaveAttribute(
      'href',
      '/catalog',
    )
    expect(screen.queryByRole('combobox', { name: 'Сортування' })).not.toBeInTheDocument()
  })

  it('while the list is read again after a removal, the remaining rows stay on screen', async () => {
    const user = userEvent.setup()
    const items = [felix, amadoka]
    let gets = 0
    let releaseReload: (() => void) | undefined

    mockApiRequest.mockImplementation(
      async (_path: string, options: { method?: string } = {}): Promise<unknown> => {
        if ((options.method ?? 'GET') === 'DELETE') {
          items.splice(0, 1)

          return undefined
        }

        gets += 1
        if (gets > 1) {
          await new Promise<void>((resolve) => {
            releaseReload = resolve
          })
        }

        return { items: [...items] }
      },
    )

    render(<WishlistPage />)

    await user.click(
      await screen.findByRole('button', { name: 'Прибрати з вішліста: Felix Austria' }),
    )

    await waitFor(() => {
      expect(releaseReload).toBeDefined()
    })
    const list = screen.getByRole('link', { name: 'Амадока' }).closest('ul')

    expect(list).toHaveAttribute('aria-busy', 'true')
    expect(screen.queryByText('Завантажую вішліст…')).not.toBeInTheDocument()

    releaseReload?.()

    await waitFor(() => {
      expect(list).toHaveAttribute('aria-busy', 'false')
    })
    expect(screen.getByRole('link', { name: 'Амадока' })).toBeInTheDocument()
  })

  it('a later read that fails keeps the list and says the refresh failed', async () => {
    const user = userEvent.setup()
    let gets = 0

    mockApiRequest.mockImplementation(
      async (_path: string, options: { method?: string } = {}): Promise<unknown> => {
        if ((options.method ?? 'GET') === 'DELETE') return undefined

        gets += 1
        if (gets > 1) throw failure

        return { items: [felix, amadoka] }
      },
    )

    render(<WishlistPage />)

    await user.click(
      await screen.findByRole('button', { name: 'Прибрати з вішліста: Felix Austria' }),
    )

    expect(await screen.findByText(/Не вдалося оновити: Сервер недоступний/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Амадока' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Felix Austria' })).not.toBeInTheDocument()
  })
})

describe('гість', () => {
  it('is sent to sign in and back to the wishlist afterwards (BS-146 returnTo)', async () => {
    window.history.replaceState(null, '', '/wishlist')
    mockSessionState = { status: 'guest' }
    serveWishlist([])

    render(<WishlistPage />)

    expect(screen.getByText('Потрібен вхід. Переадресовую…')).toBeInTheDocument()
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/login?returnTo=%2Fwishlist')
    })
    expect(screen.queryByRole('link', { name: 'Додати у вішліст' })).not.toBeInTheDocument()
  })
})
