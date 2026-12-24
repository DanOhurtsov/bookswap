/** @jest-environment jsdom */

import '@testing-library/jest-dom'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type {
  Me,
  PersonProfile,
  PublicUser,
  VisibleCopy,
  VisibleLibraryGroup,
  VisibleLibraryResponse,
} from '@bookswap/shared'
import { QueryClient } from '@tanstack/react-query'
import { ApiRequestError } from '@/app/lib/api'
import { announceResourceChanged } from '@/app/lib/resource-sync'
import { withQueryClient } from '@/app/lib/test-query-client'
import { LegacyPersonRedirect, PersonScreen } from './PersonScreen'

jest.mock('@/app/lib/api', () => {
  const actual = jest.requireActual<typeof import('@/app/lib/api')>('@/app/lib/api')

  return { ...actual, apiRequest: jest.fn() }
})

const mockReplace = jest.fn()

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace }),
}))

jest.mock('@/app/lib/use-session', () => ({ useSession: jest.fn() }))

const { apiRequest } = jest.requireMock<{ apiRequest: jest.Mock }>('@/app/lib/api')
const { useSession } = jest.requireMock<{ useSession: jest.Mock }>('@/app/lib/use-session')

/** Her id and her nickname differ on purpose: a link built from the id would not pass. */
const MARTA: PublicUser = { id: 'user-2', displayName: 'Марта', handle: 'marta', avatarUrl: null }

const LIBRARY: VisibleLibraryResponse = { owner: MARTA, groups: [] }

/** Марта as a friend sees her: the full profile and the loans between us. */
const FRIEND_PROFILE: PersonProfile = {
  user: MARTA,
  relation: 'FRIENDS',
  details: { city: 'Львів', bio: 'Читаю повільно.', friendsSince: '2026-08-15T10:00:00.000Z' },
  loans: { total: 0, open: [], history: [] },
}

/** Марта as a stranger sees her: the nickname, no details. */
const STRANGER_PROFILE: PersonProfile = {
  user: MARTA,
  relation: 'NONE',
  details: null,
  loans: { total: 0, open: [], history: [] },
}

function notFound(): ApiRequestError {
  return new ApiRequestError(404, { code: 'NOT_FOUND', message: 'Користувача не знайдено' })
}

function forbidden(): ApiRequestError {
  return new ApiRequestError(403, { code: 'FORBIDDEN', message: 'Ця бібліотека недоступна' })
}

/** The API as these screens see it: the person by nickname or id, and her library by id. */
function serve(answers: Record<string, () => Promise<unknown>>): void {
  apiRequest.mockImplementation((path: string) => {
    const answer = answers[path]

    return answer === undefined ? Promise.reject(new Error(`unexpected ${path}`)) : answer()
  })
}

function requestedPaths(): string[] {
  return apiRequest.mock.calls.map(([path]) => path as string)
}

beforeAll(() => {
  // jsdom has no modal dialogs: `showModal()` and `close()` only toggle `open`.
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open')
  }
})

beforeEach(() => {
  jest.clearAllMocks()
  window.history.replaceState(null, '', '/u/marta')
  apiRequest.mockReset()
  useSession.mockReturnValue({
    state: { status: 'authenticated', user: { id: 'viewer-1' } as Me },
    reload: jest.fn(),
  })
})

describe('PersonScreen: /u/<handle> (BS-148)', () => {
  it.each([false, true])(
    'uses the canvas palette while the session loads (legacy: %s)',
    (legacy) => {
      useSession.mockReturnValue({ state: { status: 'loading' }, reload: jest.fn() })

      render(
        withQueryClient(
          legacy ? <LegacyPersonRedirect userId="user-2" /> : <PersonScreen handle="marta" />,
        ),
      )

      expect(screen.getByText('Завантажую…')).toBeInTheDocument()
      expect(screen.getByRole('main')).toHaveClass('canvas-theme')
      expect(apiRequest).not.toHaveBeenCalled()
    },
  )

  it('keeps the canvas palette while the person lookup is pending', () => {
    serve({ '/users/handles/marta': () => new Promise(() => undefined) })

    render(withQueryClient(<PersonScreen handle="marta" />))

    expect(screen.getByText('Завантажую…')).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveClass('canvas-theme')
  })

  it('finds the person by nickname, then shows her profile and her library', async () => {
    serve({
      '/users/handles/marta': () => Promise.resolve(MARTA),
      '/users/user-2/profile': () => Promise.resolve(FRIEND_PROFILE),
      '/users/user-2/library': () => Promise.resolve(LIBRARY),
    })

    render(withQueryClient(<PersonScreen handle="marta" />))

    expect(await screen.findByRole('heading', { level: 1, name: 'Марта' })).toBeInTheDocument()
    // BS-154 review: the shelf is drawn for the pair the profile answered — after it, not beside it.
    expect(await screen.findByRole('heading', { level: 2, name: 'Бібліотека' })).toBeInTheDocument()
    expect(await screen.findByText('У бібліотеці поки немає книжок')).toBeInTheDocument()
    expect([...requestedPaths()].sort()).toEqual([
      '/users/handles/marta',
      '/users/user-2/library',
      '/users/user-2/profile',
    ])
  })

  it('asks for the nickname as it is stored: lowercase', async () => {
    serve({
      '/users/handles/marta': () => Promise.resolve(MARTA),
      '/users/user-2/profile': () => Promise.resolve(FRIEND_PROFILE),
      '/users/user-2/library': () => Promise.resolve(LIBRARY),
    })

    render(withQueryClient(<PersonScreen handle="Marta" />))

    expect(await screen.findByRole('heading', { level: 1, name: 'Марта' })).toBeInTheDocument()
    expect(requestedPaths()[0]).toBe('/users/handles/marta')
  })

  it('an unknown or blocked person: «not found», and neither profile nor library is asked for', async () => {
    serve({ '/users/handles/marta': () => Promise.reject(notFound()) })

    render(withQueryClient(<PersonScreen handle="marta" />))

    expect(await screen.findByText('Користувача не знайдено')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'До друзів' })).toHaveAttribute('href', '/friends')
    expect(requestedPaths()).toEqual(['/users/handles/marta'])
  })

  it('a nickname that cannot exist is «not found» without asking the server', () => {
    render(withQueryClient(<PersonScreen handle="a--b" />))

    expect(screen.getByText('Користувача не знайдено')).toBeInTheDocument()
    expect(apiRequest).not.toHaveBeenCalled()
  })

  it.each([
    { address: '/u/marta?view=available#copy-1', legacy: false },
    { address: '/users/user-2/library?view=available#copy-1', legacy: true },
  ])(
    'a guest returns to $address after sign-in, without a lookup first',
    async ({ address, legacy }) => {
      window.history.replaceState(null, '', address)
      useSession.mockReturnValue({ state: { status: 'guest' }, reload: jest.fn() })

      render(
        withQueryClient(
          legacy ? <LegacyPersonRedirect userId="user-2" /> : <PersonScreen handle="marta" />,
        ),
      )

      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith(`/login?returnTo=${encodeURIComponent(address)}`)
      })
      expect(apiRequest).not.toHaveBeenCalled()
    },
  )

  it('a failed session check keeps the address in its sign-in link and does not redirect', () => {
    const address = '/u/marta?view=available#copy-1'

    window.history.replaceState(null, '', address)
    useSession.mockReturnValue({
      state: { status: 'error', message: 'Сервіс недоступний' },
      reload: jest.fn(),
    })

    render(withQueryClient(<PersonScreen handle="marta" />))

    expect(screen.getByRole('link', { name: 'Увійти' })).toHaveAttribute(
      'href',
      `/login?returnTo=${encodeURIComponent(address)}`,
    )
    expect(mockReplace).not.toHaveBeenCalled()
    expect(apiRequest).not.toHaveBeenCalled()
  })
})

describe('LegacyPersonRedirect: /users/<id>/library (BS-148)', () => {
  it('replaces the old address with /u/<handle>, without loading the library', async () => {
    serve({ '/users/user-2': () => Promise.resolve(MARTA) })

    render(withQueryClient(<LegacyPersonRedirect userId="user-2" />))

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/u/marta')
    })
    expect(requestedPaths()).toEqual(['/users/user-2'])
  })

  it('an unknown or blocked person: «not found», and no redirect', async () => {
    serve({ '/users/user-2': () => Promise.reject(notFound()) })

    render(withQueryClient(<LegacyPersonRedirect userId="user-2" />))

    expect(await screen.findByText('Користувача не знайдено')).toBeInTheDocument()
    expect(mockReplace).not.toHaveBeenCalled()
  })
})

/** Марта's shelf with one «Дюна» at home; `myActiveLoan` is the viewer's own open loan on it. */
function shelfWith(myActiveLoan: VisibleCopy['myActiveLoan']): VisibleLibraryResponse {
  return {
    owner: MARTA,
    groups: [
      {
        edition: {
          id: 'ed-1',
          workId: 'work-1',
          translationId: null,
          textKind: 'ORIGINAL',
          publisher: null,
          year: null,
          isbn13: null,
          pageCount: null,
          coverUrl: null,
          format: 'PAPERBACK',
          lang: 'uk',
          translator: null,
          revision: 1,
        },
        work: {
          id: 'work-1',
          title: 'Дюна',
          origLang: 'uk',
          firstPubYear: null,
          description: null,
          createdAt: '2026-01-01T00:00:00.000Z',
          revision: 1,
        },
        authors: [],
        copies: [
          {
            id: 'copy-1',
            status: 'AVAILABLE',
            condition: 'GOOD',
            isHome: true,
            holder: null,
            myActiveLoan,
            canRequest: myActiveLoan === null,
            expectedReturnAt: null,
          } as VisibleCopy,
        ],
        counts: { total: 1, home: 1, out: 0 },
        inWishlist: false,
      },
    ],
  }
}

describe('PersonScreen: «Попросити» (рішення PO від 10.11.2026)', () => {
  it('the shelf read again after the request stays on screen: «Запит надіслано» outlives it, then «Закрити» shows the way to the sent request', async () => {
    let shelf = shelfWith(null)

    serve({
      '/users/handles/marta': () => Promise.resolve(MARTA),
      '/users/user-2/profile': () => Promise.resolve(FRIEND_PROFILE),
      '/users/user-2/library': () => Promise.resolve(shelf),
      '/loans': () => {
        shelf = shelfWith({ id: 'loan-9', status: 'REQUESTED' })

        return Promise.resolve({ loan: { id: 'loan-9' } })
      },
    })

    render(withQueryClient(<PersonScreen handle="marta" />))

    await userEvent.click(await screen.findByRole('button', { name: 'Попросити' }))
    await userEvent.click(screen.getByRole('button', { name: 'Надіслати запит' }))

    const sent = await screen.findByRole('heading', { name: 'Запит надіслано' })

    // The shelf and the profile (the loans between us) are read again; nothing else is.
    await waitFor(() => {
      expect(requestedPaths().filter((path) => path === '/users/user-2/library')).toHaveLength(2)
    })
    await waitFor(() => {
      expect(requestedPaths().filter((path) => path === '/users/user-2/profile')).toHaveLength(2)
    })
    expect(requestedPaths().filter((path) => path === '/loans')).toHaveLength(1)
    expect(sent).toBeInTheDocument()
    expect(
      within(screen.getByRole('status')).getByRole('link', { name: 'Відкрити запит' }),
    ).toHaveAttribute('href', '/loans?loanId=loan-9&role=borrower')

    // jsdom has no wide viewport: the form is the phone's sheet, whose own ✕ is also «Закрити».
    await userEvent.click(
      within(screen.getByRole('status')).getByRole('button', { name: 'Закрити' }),
    )

    expect(screen.getByRole('link', { name: 'Запит надіслано' })).toHaveAttribute(
      'href',
      '/loans?loanId=loan-9&role=borrower',
    )
    expect(screen.queryByRole('button', { name: 'Попросити' })).not.toBeInTheDocument()
  })
})

/** One edition on Марта's shelf, built from `shelfWith`'s «Дюна». */
function groupOf(
  id: string,
  title: string,
  copy: Partial<VisibleCopy>,
  inWishlist = false,
): VisibleLibraryGroup {
  const [base] = shelfWith(null).groups

  if (base === undefined) throw new Error('shelfWith has a group')

  const [baseCopy] = base.copies

  if (baseCopy === undefined) throw new Error('shelfWith has a copy')

  return {
    ...base,
    edition: { ...base.edition, id: `ed-${id}`, workId: `work-${id}` },
    work: { ...base.work, id: `work-${id}`, title },
    copies: [{ ...baseCopy, id: `copy-${id}`, ...copy }],
    inWishlist,
  }
}

function serveProfile(profile: PersonProfile, library: () => Promise<unknown>): void {
  serve({
    '/users/handles/marta': () => Promise.resolve(MARTA),
    '/users/user-2/profile': () => Promise.resolve(profile),
    '/users/user-2/library': library,
    '/friends/requests': () => Promise.resolve({ relation: 'REQUEST_SENT' }),
    '/friends/user-2': () => Promise.resolve(undefined),
  })
}

describe('PersonScreen: «Профіль друга» (BS-154)', () => {
  it('shows a friend the full header, the counters from the shelf seen, and history, no mutual friends', async () => {
    serveProfile(
      {
        ...FRIEND_PROFILE,
        loans: {
          total: 3,
          open: [],
          history: [
            {
              loanId: 'l-1',
              role: 'borrower',
              title: 'Фундація',
              returnedAt: '2026-09-12T10:00:00.000Z',
            },
            { loanId: 'l-2', role: 'owner', title: 'Дюна', returnedAt: '2026-08-01T10:00:00.000Z' },
          ],
        },
      },
      () =>
        Promise.resolve({
          owner: MARTA,
          groups: [
            groupOf('a', 'Дюна', {}),
            groupOf('b', 'Тигролови', {
              status: 'LENT_OUT',
              isHome: false,
              canRequest: false,
              expectedReturnAt: '2026-12-14',
            }),
          ],
        }),
    )

    render(withQueryClient(<PersonScreen handle="marta" />))

    expect(await screen.findByText('@marta · Львів · друзі з 08.2026')).toBeInTheDocument()
    expect(screen.getByText('Читаю повільно.')).toBeInTheDocument()

    const stats = await screen.findByText('книжок у бібліотеці')

    await waitFor(() => {
      expect(stats.closest('.person-stat')).toHaveTextContent('2')
    })
    expect(screen.getByText('можна попросити зараз').closest('.person-stat')).toHaveTextContent('1')
    expect(screen.getByText('позик між вами').closest('.person-stat')).toHaveTextContent('3')

    expect(screen.getByText('Ви брали «Фундація»')).toBeInTheDocument()
    expect(screen.getByText('У вас брали «Дюна»')).toBeInTheDocument()
    expect(screen.getByText('повернуто 12.09.26')).toBeInTheDocument()

    // Who may see mutual friends is not decided yet: the page names none, not even «0».
    expect(screen.queryByText(/спільн/)).not.toBeInTheDocument()
    expect(screen.getByText('Позичена до 14.12.26')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Недоступна зараз' })).toBeDisabled()
  })

  it('opens a direct link for someone who is not a friend: no private details, the shelf closed', async () => {
    serveProfile(STRANGER_PROFILE, () => Promise.reject(forbidden()))

    render(withQueryClient(<PersonScreen handle="marta" />))

    expect(await screen.findByText('Бібліотеку приховано')).toBeInTheDocument()
    expect(
      screen.getByText('Марта не показує бібліотеку тим, хто не в друзях.'),
    ).toBeInTheDocument()
    expect(screen.getByText('@marta')).toBeInTheDocument()
    expect(screen.queryByText(/спільн/)).not.toBeInTheDocument()
    expect(screen.queryByText('Львів')).not.toBeInTheDocument()
    // A closed shelf is not an empty one: the counters say «—», not «0».
    expect(screen.getByText('книжок у бібліотеці').closest('.person-stat')).toHaveTextContent('—')

    await userEvent.click(screen.getByRole('button', { name: 'Додати в друзі' }))

    await waitFor(() => {
      expect(apiRequest).toHaveBeenCalledWith(
        '/friends/requests',
        expect.objectContaining({ method: 'POST', body: { userId: 'user-2' } }),
      )
    })
  })

  it('a friend whose shelf is closed to friends: the owner’s choice, said as such', async () => {
    serveProfile(FRIEND_PROFILE, () => Promise.reject(forbidden()))

    render(withQueryClient(<PersonScreen handle="marta" />))

    expect(
      await screen.findByText('Марта не показує свою бібліотеку навіть друзям.'),
    ).toBeInTheDocument()
  })

  it('a request for my book is the banner, with «Відповісти» on that very loan', async () => {
    serveProfile(
      {
        ...FRIEND_PROFILE,
        loans: {
          total: 0,
          open: [
            {
              loanId: 'loan-7',
              state: 'REQUEST',
              role: 'owner',
              status: 'REQUESTED',
              title: 'Сто років самотності',
              dueAt: '2026-11-30T23:59:59.999Z',
            },
          ],
          history: [],
        },
      },
      () => Promise.resolve(LIBRARY),
    )

    render(withQueryClient(<PersonScreen handle="marta" />))

    expect(
      await screen.findByText(
        (_, node) =>
          node?.classList.contains('person-banner__text') === true &&
          node.textContent === 'Запит на вашу книжку «Сто років самотності» · поверне до 30.11.26',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Відповісти' })).toHaveAttribute(
      'href',
      '/loans?loanId=loan-7',
    )
  })

  it('filters the shelf by the search and the chips, on the shelf already loaded', async () => {
    serveProfile(FRIEND_PROFILE, () =>
      Promise.resolve({
        owner: MARTA,
        groups: [
          groupOf('a', 'Дюна', {}),
          groupOf('b', 'Тигролови', { status: 'LENT_OUT', isHome: false, canRequest: false }),
          groupOf('c', 'Фундація', {}, true),
        ],
      }),
    )

    render(withQueryClient(<PersonScreen handle="marta" />))

    const books = await screen.findByRole('list', { name: 'Книжки' })
    const titles = () =>
      within(screen.getByRole('list', { name: 'Книжки' }))
        .getAllByRole('link')
        .map((link) => link.textContent)

    expect(within(books).getAllByRole('link')).toHaveLength(3)

    await userEvent.click(screen.getByRole('button', { name: 'Вільні зараз' }))
    expect(titles()).toEqual(['Дюна', 'Фундація'])
    expect(screen.getByRole('button', { name: 'Вільні зараз' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    await userEvent.click(screen.getByRole('button', { name: 'З вашого вішліста' }))
    expect(titles()).toEqual(['Фундація'])
    expect(screen.getByText('Вільна · є у вашому вішлісті')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Усі' }))
    await userEvent.type(screen.getByRole('searchbox', { name: 'Пошук у бібліотеці' }), 'тигр')
    expect(titles()).toEqual(['Тигролови'])

    await userEvent.type(screen.getByRole('searchbox', { name: 'Пошук у бібліотеці' }), 'xyz')
    expect(screen.getByText('Нічого не знайдено')).toBeInTheDocument()

    const libraryReads = requestedPaths().filter((path) => path === '/users/user-2/library')

    expect(libraryReads).toHaveLength(1)
  })

  it('removes a friend after a confirmation, then reads the pair again', async () => {
    serveProfile(FRIEND_PROFILE, () => Promise.resolve(LIBRARY))

    render(withQueryClient(<PersonScreen handle="marta" />))

    await userEvent.click(await screen.findByRole('button', { name: 'Інші дії: Марта' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Видалити з друзів' }))

    const dialog = await screen.findByRole('alertdialog', { name: 'Видалити Марта з друзів?' })

    expect(apiRequest).not.toHaveBeenCalledWith('/friends/user-2', expect.anything())

    await userEvent.click(within(dialog).getByRole('button', { name: 'Видалити' }))

    await waitFor(() => {
      expect(apiRequest).toHaveBeenCalledWith('/friends/user-2', { method: 'DELETE' })
    })
    await waitFor(() => {
      expect(requestedPaths().filter((path) => path === '/users/user-2/profile')).toHaveLength(2)
    })
  })
})

describe('PersonScreen: доступ змінився, поки профіль відкрито (BS-154, рев’ю)', () => {
  /** Марта as a friend, with everything private on screen: bio, history, a loan, her shelf. */
  const FULL: PersonProfile = {
    ...FRIEND_PROFILE,
    loans: {
      total: 1,
      open: [
        {
          loanId: 'loan-5',
          state: 'LENDING',
          role: 'owner',
          status: 'HANDED_OVER',
          title: 'Тигролови',
          dueAt: null,
        },
      ],
      history: [
        {
          loanId: 'l-1',
          role: 'borrower',
          title: 'Фундація',
          returnedAt: '2026-09-12T10:00:00.000Z',
        },
      ],
    },
  }
  const SHELF: VisibleLibraryResponse = { owner: MARTA, groups: [groupOf('a', 'Дюна', {})] }

  let profileAnswer: () => Promise<unknown>
  let shelfAnswer: () => Promise<unknown>

  beforeEach(() => {
    profileAnswer = () => Promise.resolve(FULL)
    shelfAnswer = () => Promise.resolve(SHELF)
    serve({
      '/users/handles/marta': () => Promise.resolve(MARTA),
      '/users/user-2/profile': () => profileAnswer(),
      '/users/user-2/library': () => shelfAnswer(),
    })
  })

  async function expectFullProfile(): Promise<void> {
    expect(await screen.findByText('Читаю повільно.')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Дюна' })).toBeInTheDocument()
    expect(screen.getByText('Ви брали «Фундація»')).toBeInTheDocument()
    expect(screen.getByText('Ваша «Тигролови» у друга')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Інші дії: Марта' })).toBeInTheDocument()
  }

  /** Nothing the friendship let me see is left: bio, details, history, loans, shelf, actions. */
  function expectNothingPrivate(): void {
    expect(screen.queryByText('Читаю повільно.')).not.toBeInTheDocument()
    expect(screen.queryByText(/Львів/)).not.toBeInTheDocument()
    expect(screen.queryByText(/друзі з/)).not.toBeInTheDocument()
    expect(screen.queryByText('Ви брали «Фундація»')).not.toBeInTheDocument()
    expect(screen.queryByText('Ваша «Тигролови» у друга')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Дюна' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Інші дії: Марта' })).not.toBeInTheDocument()
  }

  it.each([
    ['404', notFound],
    ['403', forbidden],
  ])(
    'a re-read answered %s drops the whole profile at once and says it is unavailable',
    async (_, refusal) => {
      render(withQueryClient(<PersonScreen handle="marta" />))
      await expectFullProfile()

      profileAnswer = () => Promise.reject(refusal())
      shelfAnswer = () => Promise.reject(forbidden())
      act(() => {
        announceResourceChanged('friends')
      })

      expect(
        await screen.findByRole('heading', { name: 'Профіль недоступний' }),
      ).toBeInTheDocument()
      expectNothingPrivate()
      expect(
        screen.queryByRole('heading', { level: 2, name: 'Бібліотека' }),
      ).not.toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Спільна історія' })).not.toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'До друзів' })).toHaveAttribute('href', '/friends')
    },
  )

  it('a re-read answered with the profile a stranger may see draws exactly that answer', async () => {
    render(withQueryClient(<PersonScreen handle="marta" />))
    await expectFullProfile()

    profileAnswer = () => Promise.resolve(STRANGER_PROFILE)
    shelfAnswer = () => Promise.reject(forbidden())
    act(() => {
      announceResourceChanged('friends')
    })

    expect(await screen.findByRole('button', { name: 'Додати в друзі' })).toBeInTheDocument()
    expectNothingPrivate()
    expect(await screen.findByText('Бібліотеку приховано')).toBeInTheDocument()
    expect(screen.getByText('@marta')).toBeInTheDocument()
    expect(screen.getByText('Ви ще не позичали книжок одне одному.')).toBeInTheDocument()
  })

  it('opening the address again never shows the profile remembered from before', async () => {
    // The app's own cache keeps queries for minutes: the profile must not live in it.
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const first = render(withQueryClient(<PersonScreen handle="marta" />, client))

    await expectFullProfile()
    first.unmount()

    let answer: (profile: PersonProfile) => void = () => undefined

    profileAnswer = () =>
      new Promise((resolve) => {
        answer = resolve
      })
    render(withQueryClient(<PersonScreen handle="marta" />, client))

    expect(await screen.findByLabelText('Завантажую профіль')).toBeInTheDocument()
    expect(screen.queryByText('Читаю повільно.')).not.toBeInTheDocument()
    expect(screen.queryByText('Ви брали «Фундація»')).not.toBeInTheDocument()

    act(() => {
      answer(STRANGER_PROFILE)
    })

    expect(await screen.findByRole('button', { name: 'Додати в друзі' })).toBeInTheDocument()
    expect(screen.queryByText('Читаю повільно.')).not.toBeInTheDocument()
  })
})
