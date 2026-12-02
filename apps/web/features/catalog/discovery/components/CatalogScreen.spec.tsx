/** @jest-environment jsdom */

import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'
import type { CatalogDiscoveryResponse, CatalogDiscoveryResult } from '@bookswap/shared'
import { ApiRequestError } from '@/app/lib/api'
import { withQueryClient } from '@/app/lib/test-query-client'
import { CatalogScreen } from './CatalogScreen'

jest.mock('@/app/lib/api', () => {
  const actual = jest.requireActual<typeof import('@/app/lib/api')>('@/app/lib/api')
  return { ...actual, apiRequest: jest.fn() }
})

jest.mock('@/app/lib/use-session', () => ({
  useSession: () => ({ state: { status: 'authenticated', user: { id: 'me' } } }),
}))

/** The camera is the scanner's own business: here it reads one valid ISBN when asked. */
jest.mock('@/features/catalog/add-book/lib/load-barcode-scanner-panel', () => ({
  loadBarcodeScannerPanel: () =>
    Promise.resolve(
      ({ label, onValidIsbn }: { label?: string; onValidIsbn: (isbn: string) => void }) => (
        <button
          type="button"
          onClick={() => {
            onValidIsbn('9789660394599')
          }}
        >
          {label}
        </button>
      ),
    ),
}))

const push = jest.fn()
const replace = jest.fn()
let parameters = new URLSearchParams()

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace }),
  useSearchParams: () => parameters,
}))

const { apiRequest } = jest.requireMock<{ apiRequest: jest.Mock }>('@/app/lib/api')

function result(
  id: string,
  title: string,
  relation: 'FRIEND' | 'SELF' = 'FRIEND',
): CatalogDiscoveryResult {
  return {
    work: {
      id,
      title,
      origLang: 'uk',
      firstPubYear: 2014,
      description: null,
      createdAt: '2024-01-01T00:00:00.000Z',
      revision: 1,
    },
    authors: [{ id: 'a', name: 'Сергій Жадан', nameLatin: null, role: 'AUTHOR', position: 0 }],
    editions: [],
    matchedOn: 'TITLE',
    locations: [
      {
        owner: {
          id: relation === 'SELF' ? 'me' : 'f',
          displayName: 'Олена',
          handle: 'olena',
          avatarUrl: null,
        },
        relation,
        availableCopies: 1,
        copies: [
          {
            id: `copy-${id}`,
            editionId: 'e',
            translationId: null,
            status: 'AVAILABLE',
            expectedReturnAt: null,
            canRequest: relation === 'FRIEND',
          },
        ],
      },
    ],
  }
}

function response(overrides: Partial<CatalogDiscoveryResponse> = {}): CatalogDiscoveryResponse {
  return {
    results: [result('w-1', 'Месопотамія')],
    page: 1,
    pageSize: 12,
    scope: 'CIRCLE',
    total: 1,
    hasMore: false,
    ...overrides,
  }
}

const discoverPages = () =>
  apiRequest.mock.calls
    .map(([path]: [string]) => path)
    .filter((path: string) => path.startsWith('/catalog/discover?'))
    .map((path: string) => new URLSearchParams(path.split('?')[1]))

function renderAt(search: string) {
  parameters = new URLSearchParams(search)
  return render(withQueryClient(<CatalogScreen />))
}

const field = () => screen.getByRole('searchbox', { name: 'Назва, автор або ISBN' })

beforeEach(() => {
  jest.clearAllMocks()
  apiRequest.mockResolvedValue(response())
})

describe('the search field', () => {
  it('searches what is typed after a pause: the first page, the filters kept, no history step', async () => {
    renderAt('language=uk&page=3')
    await screen.findByRole('link', { name: 'Месопотамія' })

    await userEvent.type(field(), 'Жадан')

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith(
        '/catalog?q=%D0%96%D0%B0%D0%B4%D0%B0%D0%BD&language=uk',
        {
          scroll: false,
        },
      )
    })
    expect(replace).toHaveBeenCalledTimes(1)
    expect(push).not.toHaveBeenCalled()
  })

  it('a single character searches nothing, and Enter says why', async () => {
    renderAt('')
    await screen.findByRole('link', { name: 'Месопотамія' })

    await userEvent.type(field(), 'Ж{Enter}')
    await new Promise((resolve) => setTimeout(resolve, 400))

    expect(field()).toHaveAccessibleDescription(expect.stringMatching(/\S/))
    expect(field()).toHaveAttribute('aria-invalid', 'true')
    expect(push).not.toHaveBeenCalled()
    expect(replace).not.toHaveBeenCalled()
  })

  it('a pasted text over 200 characters is said beside the field and asked of nobody; fixed to 200, it is searched after the pause', async () => {
    const user = userEvent.setup()

    renderAt('q=Жадан')
    await screen.findByRole('link', { name: 'Месопотамія' })

    const asked = apiRequest.mock.calls.length

    await user.tripleClick(field())
    await user.paste('ж'.repeat(201))
    // Longer than the typing pause: no search starts on its own…
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(replace).not.toHaveBeenCalled()
    // …nor by Enter.
    await user.keyboard('{Enter}')

    expect(field()).toHaveValue('ж'.repeat(201))
    expect(screen.getByRole('alert')).toHaveTextContent('Запит задовгий: не більше 200 символів.')
    expect(field()).toHaveAttribute('aria-invalid', 'true')
    expect(field()).toHaveAccessibleDescription('Запит задовгий: не більше 200 символів.')
    // The address and the API are untouched; the results of «Жадан» stay on screen.
    expect(replace).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
    expect(apiRequest.mock.calls.length).toBe(asked)
    expect(screen.getByRole('link', { name: 'Месопотамія' })).toBeInTheDocument()

    await user.keyboard('{Backspace}')

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(field()).not.toHaveAttribute('aria-invalid')
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith(`/catalog?q=${encodeURIComponent('ж'.repeat(200))}`, {
        scroll: false,
      })
    })
    expect(replace).toHaveBeenCalledTimes(1)
  })

  it('Enter searches at once, as a step Back returns from', async () => {
    renderAt('')
    await screen.findByRole('link', { name: 'Месопотамія' })

    await userEvent.type(field(), 'Жадан{Enter}')

    expect(push).toHaveBeenCalledWith('/catalog?q=%D0%96%D0%B0%D0%B4%D0%B0%D0%BD')
    await new Promise((resolve) => setTimeout(resolve, 400))
    // The pause that typing started is dropped: one search, not two.
    expect(replace).not.toHaveBeenCalled()
  })

  it('✕ empties the field and returns to the overview with the filters, the focus kept in the field', async () => {
    renderAt('q=Жадан&translation=ORIGINAL')
    await screen.findByRole('link', { name: 'Месопотамія' })

    await userEvent.click(screen.getByRole('button', { name: 'Очистити пошук' }))

    expect(push).toHaveBeenCalledWith('/catalog?translation=ORIGINAL')
    expect(field()).toHaveValue('')
    expect(field()).toHaveFocus()
  })

  it('a valid ISBN from the scanner is searched in the catalog at once', async () => {
    renderAt('')
    await screen.findByRole('link', { name: 'Месопотамія' })

    await userEvent.click((await screen.findAllByRole('button', { name: 'Сканувати ISBN' }))[0]!)

    expect(push).toHaveBeenCalledWith('/catalog?q=9789660394599')
  })
})

describe('the filter chips', () => {
  it('a chip filters from the first page, the query and the size kept; the pressed one does nothing', async () => {
    renderAt('q=Жадан&page=2&pageSize=24')
    await screen.findByRole('link', { name: 'Месопотамія' })

    const availability = screen.getByRole('group', { name: 'Доступність' })

    await userEvent.click(within(availability).getByRole('button', { name: 'Лише доступні' }))
    expect(push).not.toHaveBeenCalled()

    await userEvent.click(within(availability).getByRole('button', { name: 'Разом із позиченими' }))
    expect(push).toHaveBeenCalledWith(
      '/catalog?q=%D0%96%D0%B0%D0%B4%D0%B0%D0%BD&pageSize=24&availability=ANY',
    )
  })
})

describe('the overview', () => {
  /** Every page answers with a work of its own and says there is more of 500. */
  function deepOverview() {
    apiRequest.mockImplementation((path: string) => {
      const page = Number(new URLSearchParams(path.split('?')[1]).get('page'))

      return Promise.resolve(
        response({
          page,
          total: 500,
          hasMore: true,
          results: [result(`w-${String(page)}`, `Книжка ${String(page)}`)],
        }),
      )
    })
  }

  it('on page 20, the deepest the server serves, keeps every card and the count, and offers no more', async () => {
    deepOverview()
    renderAt('page=20')

    expect(await screen.findByRole('link', { name: 'Книжка 20' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Книжка 1' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /^Книжка \d+$/ })).toHaveLength(20)
    expect(screen.getByText('Показано 20 з 500')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Показати ще/ })).not.toBeInTheDocument()
    // Nothing asks for page 21: not the button, not the pages loaded ahead, not a corrected address.
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(discoverPages().map((page) => page.get('page'))).not.toContain('21')
    expect(replace).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })

  it('on page 19 still opens the next page in place', async () => {
    deepOverview()
    renderAt('page=19')

    await screen.findByRole('link', { name: 'Книжка 19' })
    await userEvent.click(screen.getByRole('button', { name: 'Показати ще 12' }))

    expect(replace).toHaveBeenCalledWith('/catalog?page=20', { scroll: false })
  })

  it('shows the circle as cards, says how many of the total are shown, and opens the next page in place', async () => {
    apiRequest.mockResolvedValue(response({ total: 30, hasMore: true }))
    renderAt('')

    const card = await screen.findByRole('link', { name: 'Месопотамія' })

    expect(card).toHaveAccessibleDescription('Сергій Жадан У друзів: 1')
    expect(screen.getByText('Показано 1 з 30')).toHaveAttribute('aria-live', 'polite')
    // Cards carry no request: the work's page has it.
    expect(screen.queryByRole('button', { name: 'Попросити' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Показати ще 12' }))

    expect(replace).toHaveBeenCalledWith('/catalog?page=2', { scroll: false })
  })

  it('a page that fails to load keeps the cards above it and is asked again on request', async () => {
    let fail = true

    apiRequest.mockImplementation((path: string) => {
      const page = Number(new URLSearchParams(path.split('?')[1]).get('page'))

      if (page === 1) return Promise.resolve(response({ total: 2, hasMore: true }))
      if (fail)
        return Promise.reject(new ApiRequestError(500, { code: 'INTERNAL_ERROR', message: 'Збій' }))

      return Promise.resolve(response({ page, total: 2, results: [result('w-2', 'Інтернат')] }))
    })
    renderAt('page=2')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Не вдалося довантажити. Спробуйте ще раз.',
    )
    expect(screen.getByRole('link', { name: 'Месопотамія' })).toBeInTheDocument()

    fail = false
    await userEvent.click(screen.getByRole('button', { name: 'Спробувати ще раз' }))

    expect(await screen.findByRole('link', { name: 'Інтернат' })).toBeInTheDocument()
    expect(screen.getByText('Показано всі 2 книжки')).toBeInTheDocument()
  })

  it('an empty circle offers to add a book or scan one', async () => {
    apiRequest.mockResolvedValue(response({ results: [], total: 0 }))
    renderAt('')

    expect(await screen.findByRole('heading', { name: 'Нічого не знайдено' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Додати в каталог' })).toHaveAttribute(
      'href',
      '/catalog/new?q=',
    )
    expect(screen.getAllByRole('button', { name: 'Сканувати ISBN' })).toHaveLength(2)
  })
})

describe('the results', () => {
  it('a book only the viewer has says «Немає в друзів»; the hint leads to /catalog/new with the query', async () => {
    apiRequest.mockResolvedValue(response({ results: [result('w-3', 'Інтернат', 'SELF')] }))
    renderAt('q=Інтернат')

    const link = await screen.findByRole('link', { name: 'Інтернат' })

    expect(link).toHaveAccessibleDescription('Сергій Жадан · 2014 Немає в друзів')
    expect(screen.getByRole('link', { name: 'У моїй бібліотеці' })).toHaveAttribute(
      'href',
      '/library',
    )
    expect(screen.getByText('Немає потрібної книжки чи видання?')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Додати в каталог' })).toHaveAttribute(
      'href',
      '/catalog/new?q=%D0%86%D0%BD%D1%82%D0%B5%D1%80%D0%BD%D0%B0%D1%82',
    )
  })

  it('a search that could not answer says so, with a retry', async () => {
    apiRequest.mockRejectedValueOnce(
      new ApiRequestError(500, { code: 'INTERNAL_ERROR', message: 'Збій' }),
    )
    renderAt('q=Жадан')

    const alert = await screen.findByRole('alert')

    expect(
      within(alert).getByRole('heading', { name: 'Каталог тимчасово недоступний' }),
    ).toBeInTheDocument()
    await act(async () => {
      await userEvent.click(within(alert).getByRole('button', { name: 'Спробувати ще раз' }))
    })
    expect(await screen.findByRole('link', { name: 'Месопотамія' })).toBeInTheDocument()
    expect(discoverPages()).toHaveLength(2)
  })
})
