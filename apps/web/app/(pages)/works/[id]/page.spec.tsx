/** @jest-environment jsdom */

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import '@testing-library/jest-dom'
import type {
  Edition,
  WishlistResponse,
  Work,
  WorkAuthor,
  WorkDetailResponse,
  WorkHistoryResponse,
} from '@bookswap/shared'
import { withQueryClient } from '@/app/lib/test-query-client'
import WorkPage from './page'

/**
 * §6.3 і DoD 7h: «web виконує редирект на канонічний URL».
 *
 * Мокається саме `lib/api`, а не `useWork` — інакше під тестом лишилася б сама
 * лише `useEffect` у сторінці, а розбір ознаки переміщення (`redirected` →
 * `canonicalWorkId`) не перевірявся б узагалі. Так під тестом увесь ланцюг:
 * відповідь клієнта API → хук → заміна адреси.
 */

// Holders have their own component tests; here the work's own fetch sequence is the subject.
// The page reads the holders itself (`useWorkHolders`) to count friends per edition; never answered here.
jest.mock('@/features/network/index.client', () => ({
  HoldersPanel: () => null,
  useWorkHolders: () => ({ state: { status: 'loading' }, reload: jest.fn() }),
}))
// The reading-status panel has its own specs (page.reading-status.spec.tsx); its GET would shift
// the `mockImplementationOnce` order these tests rely on.
jest.mock('@/features/reading-status/index.client', () => ({ ReadingStatusCard: () => null }))

jest.mock('@/app/lib/api', () => {
  const actual = jest.requireActual<typeof import('@/app/lib/api')>('@/app/lib/api')

  return { ...actual, apiRequest: jest.fn(), apiRequestWithRedirect: jest.fn() }
})

jest.mock('@/app/lib/use-session', () => ({
  useSession: () => ({
    state: { status: 'authenticated', user: { id: 'me', name: 'Тест', email: 't@example.com' } },
    reload: jest.fn(),
    setUser: jest.fn(),
  }),
}))

const replace = jest.fn()
let routeWorkId = 'work-old'

jest.mock('next/navigation', () => ({
  useParams: () => ({ id: routeWorkId }),
  useRouter: () => ({ push: jest.fn(), replace }),
}))

const { apiRequest: mockApiRequest, apiRequestWithRedirect: mockApiRequestWithRedirect } =
  jest.requireMock<{ apiRequest: jest.Mock; apiRequestWithRedirect: jest.Mock }>('@/app/lib/api')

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
  { id: 'author-1', name: 'Тарас Шевченко', nameLatin: null, role: 'AUTHOR', position: 0 },
]

function detail(id: string, title: string): WorkDetailResponse {
  return { work: work(id, title), authors, translations: [], editions: [] }
}

function history(id: string, title: string): WorkHistoryResponse {
  return { work: work(id, title), authors, entries: [] }
}

const emptyWishlist: WishlistResponse = { items: [] }

/** Решта запитів сторінки — історія твору й вішлист — до предмета тесту не належать. */
function stubSideRequests(): void {
  mockApiRequest.mockImplementation((path: string) => {
    if (path.startsWith('/works/')) return Promise.resolve(history('work-new', 'Канонічний'))

    return Promise.resolve(emptyWishlist)
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  routeWorkId = 'work-old'
  stubSideRequests()
})

describe('Сторінка твору: канонічний URL', () => {
  it('дані приїхали через 301 — адреса замінюється на канонічну', async () => {
    mockApiRequestWithRedirect.mockResolvedValue({
      data: detail('work-new', 'Канонічний'),
      redirected: true,
    })

    render(withQueryClient(<WorkPage />))

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith('/works/work-new')
    })

    // Дані показуються канонічні, а не порожня сторінка змерженого твору.
    expect(await screen.findByRole('heading', { name: 'Канонічний' })).toBeInTheDocument()
  })

  it('звичайне читання без редиректу адресу не чіпає', async () => {
    routeWorkId = 'work-new'
    mockApiRequestWithRedirect.mockResolvedValue({
      data: detail('work-new', 'Канонічний'),
      redirected: false,
    })

    render(withQueryClient(<WorkPage />))

    expect(await screen.findByRole('heading', { name: 'Канонічний' })).toBeInTheDocument()
    expect(replace).not.toHaveBeenCalled()
  })
})

describe('Сторінка твору: додавання перекладу чи видання (BS-104)', () => {
  it('посилання живе в розділі «Видання» й несе workId цього твору', async () => {
    routeWorkId = 'work-new'
    mockApiRequestWithRedirect.mockResolvedValue({
      data: detail('work-new', 'Канонічний'),
      redirected: false,
    })

    render(withQueryClient(<WorkPage />))

    const editions = (await screen.findByRole('heading', { name: 'Видання' })).closest('section')

    expect(editions).not.toBeNull()
    expect(
      // Canvas «Work Page upd»: the same link, worded «Немає вашого видання? Додати».
      within(editions as HTMLElement).getByRole('link', { name: 'Немає вашого видання? Додати' }),
    ).toHaveAttribute('href', '/catalog/new?workId=work-new')
  })
})

describe('Сторінка твору: обкладинка видання', () => {
  const COVER = 'https://covers.openlibrary.org/b/id/42-M.jpg'
  const OTHER_COVER = 'https://covers.openlibrary.org/b/id/43-M.jpg'

  function edition(id: string, coverUrl: string | null): Edition {
    return {
      id,
      workId: 'work-new',
      translationId: null,
      textKind: 'ORIGINAL',
      lang: 'uk',
      translator: null,
      publisher: null,
      year: null,
      isbn13: null,
      format: null,
      pageCount: null,
      coverUrl,
      revision: 1,
    }
  }

  async function renderWork(editions: Edition[]): Promise<HTMLElement> {
    routeWorkId = 'work-new'
    mockApiRequestWithRedirect.mockResolvedValue({
      data: { ...detail('work-new', 'Канонічний'), editions },
      redirected: false,
    })

    const { container } = render(withQueryClient(<WorkPage />))

    await screen.findByRole('heading', { name: 'Канонічний' })

    return container
  }

  function picture(container: HTMLElement): HTMLImageElement | null {
    return container.querySelector('.work-head__cover img')
  }

  function drawn(container: HTMLElement): HTMLElement | null {
    return container.querySelector('.work-head__cover [data-slot="drawn-cover"]')
  }

  it('показує збережену обкладинку єдиного видання', async () => {
    const container = await renderWork([edition('e-1', COVER)])

    expect(picture(container)).toHaveAttribute('src', COVER)
    expect(drawn(container)).toBeNull()
  })

  it.each([null, '', 'not-a-url'])(
    'пропускає непридатну обкладинку %s, якщо інше видання має зображення',
    async (missing) => {
      const container = await renderWork([edition('e-1', missing), edition('e-2', COVER)])

      expect(picture(container)).toHaveAttribute('src', COVER)
      expect(drawn(container)).toBeNull()
    },
  )

  it('після помилки пробує наступну унікальну обкладинку, а потім малює заглушку', async () => {
    const container = await renderWork([
      edition('e-1', COVER),
      edition('e-2', COVER),
      edition('e-3', OTHER_COVER),
    ])

    const first = picture(container)

    expect(first).toHaveAttribute('src', COVER)
    if (first !== null) fireEvent.error(first)

    const second = picture(container)

    expect(second).toHaveAttribute('src', OTHER_COVER)
    if (second !== null) fireEvent.error(second)

    expect(picture(container)).toBeNull()
    expect(drawn(container)).toHaveTextContent('Канонічний')
  })

  it('малює заглушку, якщо видань немає', async () => {
    const container = await renderWork([])

    expect(picture(container)).toBeNull()
    expect(drawn(container)).toHaveTextContent('Канонічний')
  })
})
