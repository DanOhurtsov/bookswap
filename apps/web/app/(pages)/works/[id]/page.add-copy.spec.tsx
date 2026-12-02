/** @jest-environment jsdom */

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'
import type { Edition, Visibility, WorkDetailResponse } from '@bookswap/shared'
import { ApiRequestError } from '@/app/lib/api'
import { withQueryClient } from '@/app/lib/test-query-client'
import { chooseOption } from '@/components/Form/test-choose-option'
import WorkPage from './page'

/**
 * BS-79: «Додати собі» (canvas «Work Page upd»; before it, «Це моє видання» on each edition) →
 * `POST /me/library`. Кожне відкриття форми починає «Кому показувати» з
 * видимості бібліотеки поточного користувача (невідоме → FRIENDS); поки форма відкрита, оновлення профілю
 * вибору не скидає; вибір надсилається явно й профілю не змінює.
 */

// The page reads the holders itself (`useWorkHolders`) to count friends per edition; never answered here.
jest.mock('@/features/network/index.client', () => ({
  HoldersPanel: () => null,
  useWorkHolders: () => ({ state: { status: 'loading' }, reload: jest.fn() }),
}))
jest.mock('@/features/reading-status/index.client', () => ({ ReadingStatusCard: () => null }))

jest.mock('@/app/lib/api', () => {
  const actual = jest.requireActual<typeof import('@/app/lib/api')>('@/app/lib/api')

  return { ...actual, apiRequest: jest.fn(), apiRequestWithRedirect: jest.fn() }
})

type MockSession = {
  status: 'authenticated'
  user: { id: string; displayName: string; email: string; libraryVisibility?: unknown }
}

function sessionOf(libraryVisibility: unknown, id = 'me'): MockSession {
  return {
    status: 'authenticated',
    user: { id, displayName: 'Тест', email: `${id}@example.com`, libraryVisibility },
  }
}

let mockSession: MockSession = sessionOf('FRIENDS')
const mockSessionListeners = new Set<() => void>()

function setSession(next: MockSession): void {
  act(() => {
    mockSession = next
    mockSessionListeners.forEach((listener) => {
      listener()
    })
  })
}

jest.mock('@/app/lib/use-session', () => {
  const { useSyncExternalStore } = jest.requireActual<typeof import('react')>('react')

  return {
    useSession: () => ({
      state: useSyncExternalStore(
        (listener) => {
          mockSessionListeners.add(listener)

          return () => {
            mockSessionListeners.delete(listener)
          }
        },
        () => mockSession,
        () => mockSession,
      ),
      reload: jest.fn(),
      setUser: jest.fn(),
    }),
  }
})

jest.mock('next/navigation', () => ({
  useParams: () => ({ id: 'work-1' }),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}))

const { apiRequest: mockApiRequest, apiRequestWithRedirect: mockApiRequestWithRedirect } =
  jest.requireMock<{ apiRequest: jest.Mock; apiRequestWithRedirect: jest.Mock }>('@/app/lib/api')

const LABELS: Readonly<Record<Visibility, string>> = {
  PUBLIC: 'Публічно — бачить будь-хто',
  FRIENDS: 'Для друзів',
  PRIVATE: 'Приватно — тільки я',
}

const WORK = {
  id: 'work-1',
  title: 'Кобзар',
  origLang: 'uk',
  firstPubYear: null,
  description: null,
  createdAt: '2024-01-01T00:00:00.000Z',
  revision: 1,
}

const EDITION: Edition = {
  id: 'e-1',
  workId: 'work-1',
  translationId: null,
  textKind: 'ORIGINAL',
  publisher: 'Наука',
  year: 2019,
  isbn13: '9783161484100',
  pageCount: 320,
  coverUrl: null,
  format: 'HARDCOVER',
  lang: 'uk',
  translator: null,
  revision: 1,
}

const DETAIL: WorkDetailResponse = {
  work: WORK,
  authors: [],
  translations: [],
  editions: [EDITION],
}

type AddCopyBody = { editionId: string; visibility: Visibility }

let addCopyHandler: (body: AddCopyBody) => Promise<unknown>

function addCopyCalls(): AddCopyBody[] {
  return mockApiRequest.mock.calls
    .filter(([path]) => path === '/me/library')
    .map(([, options]) => (options as { body: AddCopyBody }).body)
}

/** Every write the page sent: the add, and never a profile change. */
function writes(): string[] {
  return mockApiRequest.mock.calls
    .map(([path, options]) => ({
      path: String(path),
      method: (options as { method?: string } | undefined)?.method ?? 'GET',
    }))
    .filter(({ method }) => method !== 'GET')
    .map(({ path, method }) => `${method} ${path}`)
}

beforeEach(() => {
  jest.clearAllMocks()
  mockSession = sessionOf('FRIENDS')
  addCopyHandler = () => Promise.resolve({ copy: { id: 'copy-1' } })
  mockApiRequestWithRedirect.mockResolvedValue({ data: DETAIL, redirected: false })
  mockApiRequest.mockImplementation((path: string, options?: { body?: unknown }) => {
    if (path === '/me/library') return addCopyHandler(options?.body as AddCopyBody)
    if (path.startsWith('/works/')) return Promise.resolve({ work: WORK, authors: [], entries: [] })

    return Promise.resolve({ items: [] })
  })
})

type User = ReturnType<typeof userEvent.setup>

async function openForm(user: User): Promise<void> {
  await user.click(await screen.findByRole('button', { name: 'Додати собі' }))
}

function visibilityField(): HTMLElement {
  return screen.getByRole('combobox', { name: 'Кому показувати' })
}

async function submit(user: User): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Додати примірник' }))
}

describe('«Додати собі»: видимість нового примірника (BS-79)', () => {
  it.each<Visibility>(['PUBLIC', 'FRIENDS', 'PRIVATE'])(
    'профіль %s → форма починає з нього й надсилає його явно',
    async (visibility) => {
      mockSession = sessionOf(visibility)

      const user = userEvent.setup()

      render(withQueryClient(<WorkPage />))
      await openForm(user)

      expect(visibilityField()).toHaveTextContent(LABELS[visibility])

      await submit(user)
      await screen.findByText('Примірник додано до вашої бібліотеки.')

      expect(addCopyCalls()).toEqual([expect.objectContaining({ editionId: 'e-1', visibility })])
    },
  )

  it.each([undefined, 'SECRET'])('відсутнє чи невалідне значення (%p) → FRIENDS', async (value) => {
    mockSession = sessionOf(value)

    const user = userEvent.setup()

    render(withQueryClient(<WorkPage />))
    await openForm(user)

    expect(visibilityField()).toHaveTextContent(LABELS.FRIENDS)
  })

  it('вибір людини надсилається замість профілю; профіль не змінюється', async () => {
    mockSession = sessionOf('PUBLIC')

    const user = userEvent.setup()

    render(withQueryClient(<WorkPage />))
    await openForm(user)
    await chooseOption(user, 'Кому показувати', LABELS.PRIVATE)
    await submit(user)
    await screen.findByText('Примірник додано до вашої бібліотеки.')

    expect(addCopyCalls()[0]?.visibility).toBe('PRIVATE')
    expect(writes()).toEqual(['POST /me/library'])
  })

  it('оновлення профілю, поки форма відкрита, не скидає вибору; нове відкриття читає новий профіль', async () => {
    mockSession = sessionOf('PUBLIC')

    const user = userEvent.setup()

    render(withQueryClient(<WorkPage />))
    await openForm(user)

    setSession(sessionOf('PRIVATE'))
    expect(visibilityField()).toHaveTextContent(LABELS.PUBLIC)

    await chooseOption(user, 'Кому показувати', LABELS.FRIENDS)
    setSession(sessionOf('PUBLIC'))
    expect(visibilityField()).toHaveTextContent(LABELS.FRIENDS)

    await submit(user)
    await screen.findByText('Примірник додано до вашої бібліотеки.')
    expect(addCopyCalls()[0]?.visibility).toBe('FRIENDS')

    setSession(sessionOf('PRIVATE'))
    await openForm(user)

    expect(visibilityField()).toHaveTextContent(LABELS.PRIVATE)
  })

  it('відмова сервера лишає вибір; повтор надсилає його ж', async () => {
    let attempt = 0

    addCopyHandler = () => {
      attempt += 1

      return attempt === 1
        ? Promise.reject(new ApiRequestError(404, { code: 'NOT_FOUND', message: 'Немає видання' }))
        : Promise.resolve({ copy: { id: 'copy-1' } })
    }

    const user = userEvent.setup()

    render(withQueryClient(<WorkPage />))
    await openForm(user)
    await chooseOption(user, 'Кому показувати', LABELS.PRIVATE)
    await submit(user)

    expect(await screen.findByText('Немає видання')).toBeInTheDocument()
    expect(visibilityField()).toHaveTextContent(LABELS.PRIVATE)

    await submit(user)
    await screen.findByText('Примірник додано до вашої бібліотеки.')

    expect(addCopyCalls().map((body) => body.visibility)).toEqual(['PRIVATE', 'PRIVATE'])
  })

  it('поки запит у польоті, вибір заблоковано', async () => {
    addCopyHandler = () => new Promise(() => undefined)

    const user = userEvent.setup()

    render(withQueryClient(<WorkPage />))
    await openForm(user)
    await submit(user)

    await waitFor(() => {
      expect(visibilityField()).toBeDisabled()
    })
  })

  it('інший акаунт не бачить чужої чернетки', async () => {
    mockSession = sessionOf('FRIENDS', 'alice')

    const user = userEvent.setup()

    render(withQueryClient(<WorkPage />))
    await openForm(user)
    await chooseOption(user, 'Кому показувати', LABELS.PRIVATE)

    setSession(sessionOf('PUBLIC', 'bob'))

    // The add-copy draft is a new one for the new viewer: closed, and opening it reads bob's profile.
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Додати собі' })).toBeNull()
    })
    expect(screen.queryByRole('combobox', { name: 'Кому показувати' })).toBeNull()
    await openForm(user)
    expect(visibilityField()).toHaveTextContent(LABELS.PUBLIC)
  })
})

describe('«Додати собі»: яке видання', () => {
  const SECOND: Edition = { ...EDITION, id: 'e-2', publisher: 'Дніпро', year: 1985 }

  it('одне видання вже обране; надсилається саме воно', async () => {
    const user = userEvent.setup()

    render(withQueryClient(<WorkPage />))
    await openForm(user)

    expect(within(screen.getByRole('dialog')).getByText('Наука, 2019')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Видання' })).toBeNull()
  })

  it('кілька видань: без вибору нічого не надсилається; обране — надсилається', async () => {
    mockApiRequestWithRedirect.mockResolvedValue({
      data: { ...DETAIL, editions: [EDITION, SECOND] },
      redirected: false,
    })

    const user = userEvent.setup()

    render(withQueryClient(<WorkPage />))
    await openForm(user)
    await submit(user)

    expect(
      await screen.findByText('Оберіть видання', { selector: '.field__error' }),
    ).toBeInTheDocument()
    expect(addCopyCalls()).toEqual([])

    await chooseOption(user, 'Видання', 'Дніпро, 1985')
    await submit(user)
    await screen.findByText('Примірник додано до вашої бібліотеки.')

    expect(addCopyCalls()).toEqual([expect.objectContaining({ editionId: 'e-2' })])
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('видань ще немає: «Додати собі» веде додати своє видання', async () => {
    mockApiRequestWithRedirect.mockResolvedValue({
      data: { ...DETAIL, editions: [] },
      redirected: false,
    })

    render(withQueryClient(<WorkPage />))

    expect(await screen.findByRole('link', { name: 'Додати собі' })).toHaveAttribute(
      'href',
      '/catalog/new?workId=work-1',
    )
  })
})

describe('«Додати собі»: чернетка після додавання', () => {
  const SECOND: Edition = { ...EDITION, id: 'e-2', publisher: 'Дніпро', year: 1985 }

  function noteField(): HTMLElement {
    return screen.getByRole('textbox', { name: /Нотатка/ })
  }

  function dateField(): HTMLElement {
    return screen.getByLabelText('Коли зʼявилася')
  }

  /** Condition, note and date — what the viewer types about this one copy. */
  async function describeCopy(user: User): Promise<void> {
    await chooseOption(user, 'Стан примірника', 'Потерта')
    await user.type(noteField(), 'Обкладинка підклеєна')
    fireEvent.change(dateField(), { target: { value: '2024-05-01' } })
  }

  function expectNewCopyForm(): void {
    expect(screen.getByRole('combobox', { name: 'Стан примірника' })).toHaveTextContent(
      'Добрий стан',
    )
    expect(noteField()).toHaveValue('')
    expect(dateField()).toHaveValue('')
  }

  it('після успіху наступне додавання — новий примірник: видання знову обирається, решта початкова', async () => {
    mockApiRequestWithRedirect.mockResolvedValue({
      data: { ...DETAIL, editions: [EDITION, SECOND] },
      redirected: false,
    })

    const user = userEvent.setup()

    render(withQueryClient(<WorkPage />))
    await openForm(user)
    await chooseOption(user, 'Видання', 'Наука, 2019')
    await chooseOption(user, 'Кому показувати', LABELS.PRIVATE)
    await describeCopy(user)
    await submit(user)
    await screen.findByText('Примірник додано до вашої бібліотеки.')

    // The profile changed meanwhile: the next copy starts from it, not from the last copy's choice.
    setSession(sessionOf('PUBLIC'))
    await openForm(user)

    expect(screen.getByRole('combobox', { name: 'Видання' })).toHaveTextContent('Оберіть видання')
    expect(visibilityField()).toHaveTextContent(LABELS.PUBLIC)
    expectNewCopyForm()

    // A new choice is required: the last copy's edition is not sent by default.
    await submit(user)
    expect(
      await screen.findByText('Оберіть видання', { selector: '.field__error' }),
    ).toBeInTheDocument()
    expect(addCopyCalls()).toHaveLength(1)

    await chooseOption(user, 'Видання', 'Дніпро, 1985')
    await submit(user)
    await waitFor(() => {
      expect(addCopyCalls()).toHaveLength(2)
    })

    expect(addCopyCalls()).toEqual([
      {
        editionId: 'e-1',
        condition: 'WORN',
        visibility: 'PRIVATE',
        note: 'Обкладинка підклеєна',
        acquiredAt: '2024-05-01',
      },
      { editionId: 'e-2', condition: 'GOOD', visibility: 'PUBLIC', note: null, acquiredAt: null },
    ])
  })

  it('одне видання: після успіху воно знову обране, решта початкова', async () => {
    const user = userEvent.setup()

    render(withQueryClient(<WorkPage />))
    await openForm(user)
    await describeCopy(user)
    await submit(user)
    await screen.findByText('Примірник додано до вашої бібліотеки.')

    await openForm(user)

    expect(within(screen.getByRole('dialog')).getByText('Наука, 2019')).toBeInTheDocument()
    expectNewCopyForm()

    await submit(user)
    await waitFor(() => {
      expect(addCopyCalls()).toHaveLength(2)
    })
    expect(addCopyCalls()[1]).toEqual({
      editionId: 'e-1',
      condition: 'GOOD',
      visibility: 'FRIENDS',
      note: null,
      acquiredAt: null,
    })
  })

  it('після відмови сервера введене лишається, і повтор надсилає те саме', async () => {
    mockApiRequestWithRedirect.mockResolvedValue({
      data: { ...DETAIL, editions: [EDITION, SECOND] },
      redirected: false,
    })

    let attempt = 0

    addCopyHandler = () => {
      attempt += 1

      return attempt === 1
        ? Promise.reject(new ApiRequestError(503, { code: 'INTERNAL_ERROR', message: 'Збій' }))
        : Promise.resolve({ copy: { id: 'copy-1' } })
    }

    const user = userEvent.setup()

    render(withQueryClient(<WorkPage />))
    await openForm(user)
    await chooseOption(user, 'Видання', 'Дніпро, 1985')
    await describeCopy(user)
    await submit(user)

    expect(await screen.findByText('Збій')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Видання' })).toHaveTextContent('Дніпро, 1985')
    expect(screen.getByRole('combobox', { name: 'Стан примірника' })).toHaveTextContent('Потерта')
    expect(noteField()).toHaveValue('Обкладинка підклеєна')
    expect(dateField()).toHaveValue('2024-05-01')

    await submit(user)
    await screen.findByText('Примірник додано до вашої бібліотеки.')

    const sent = {
      editionId: 'e-2',
      condition: 'WORN',
      visibility: 'FRIENDS',
      note: 'Обкладинка підклеєна',
      acquiredAt: '2024-05-01',
    }

    expect(addCopyCalls()).toEqual([sent, sent])
  })
})
