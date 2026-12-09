/** @jest-environment jsdom */

import '@testing-library/jest-dom'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AcceptInvitationResponse, ResolveInvitationResponse } from '@bookswap/shared'
import { ApiRequestError } from '@/app/lib/api'
import { withQueryClient } from '@/app/lib/test-query-client'
import { InviteAcceptance } from './InviteAcceptance'

jest.mock('@/app/lib/api', () => {
  const actual = jest.requireActual<typeof import('@/app/lib/api')>('@/app/lib/api')

  return { ...actual, apiRequest: jest.fn() }
})

type MockSession = { status: string; message?: string; user?: { id: string } }

/** The page keys its body by the viewer: only `user.id` of the session is read. */
const signedIn = (id = 'viewer-1'): MockSession => ({ status: 'authenticated', user: { id } })

let sessionState: MockSession = signedIn()

const reloadSession = jest.fn()

jest.mock('@/app/lib/use-session', () => ({
  useSession: () => ({ state: sessionState, reload: reloadSession }),
}))

const replace = jest.fn()

// A stable router object, as in Next: the component's effect depends on it.
const router = { replace }

jest.mock('next/navigation', () => ({ useRouter: () => router }))

const { apiRequest } = jest.requireMock<{ apiRequest: jest.Mock }>('@/app/lib/api')

const inviter = { id: 'inv-1', displayName: 'Марта', handle: 'marta', avatarUrl: null }

function resolved(over: Partial<ResolveInvitationResponse> = {}): ResolveInvitationResponse {
  return { state: 'ACTIVE', inviter, relation: 'NONE', ...over }
}

function apiError(code: string, status: number): ApiRequestError {
  return new ApiRequestError(status, { code, message: code } as never)
}

function open(hash: string): void {
  window.history.replaceState(null, '', `/invite${hash}`)
}

function renderPage() {
  return render(withQueryClient(<InviteAcceptance />))
}

/** A promise the test settles by hand: the request is still on its way until then. */
function deferred<T>() {
  let resolve: (value: T) => void = () => undefined
  let reject: (reason: unknown) => void = () => undefined
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve
    reject = onReject
  })

  return { promise, resolve, reject }
}

const acceptedAnswer: AcceptInvitationResponse = { relation: 'FRIENDS', inviter }

/** Resolve answers `resolved()`; accept answers what `onAccept` gives. */
function answerAccept(onAccept: () => Promise<unknown>): void {
  apiRequest.mockImplementation((path: string) =>
    path === '/invitations/accept' ? onAccept() : Promise.resolve(resolved()),
  )
}

beforeEach(() => {
  jest.clearAllMocks()
  sessionState = signedIn()
  window.sessionStorage.clear()
  apiRequest.mockResolvedValue(resolved())
  open('#tok-123')
})

const calls = (path: string): unknown[][] =>
  apiRequest.mock.calls.filter(([p]: [string]) => p === path)

describe('InviteAcceptance', () => {
  it('guest: stashes the token and goes to login with returnTo, without calling the API', async () => {
    sessionState = { status: 'guest' }
    renderPage()

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login?returnTo=/invite'))
    expect(window.sessionStorage.getItem('bookswap.invite-token')).toBe('tok-123')
    expect(apiRequest).not.toHaveBeenCalled()
  })

  it('resumes from the stash after login, then clears it and the fragment', async () => {
    open('')
    window.sessionStorage.setItem('bookswap.invite-token', 'stashed')
    renderPage()

    expect(await screen.findByRole('button', { name: 'Прийняти дружбу' })).toBeInTheDocument()
    expect(apiRequest).toHaveBeenCalledWith(
      '/invitations/resolve',
      expect.objectContaining({ body: { token: 'stashed' } }),
    )
    expect(window.sessionStorage.getItem('bookswap.invite-token')).toBeNull()
  })

  it('strips the fragment from the address once it is read', async () => {
    renderPage()
    await screen.findByRole('button', { name: 'Прийняти дружбу' })

    expect(window.location.hash).toBe('')
  })

  it('shows the inviter and never accepts before an explicit click', async () => {
    renderPage()

    expect(await screen.findByText('Марта')).toBeInTheDocument()
    expect(calls('/invitations/accept')).toHaveLength(0)

    await userEvent.click(screen.getByRole('button', { name: 'Прийняти дружбу' }))

    await waitFor(() => expect(calls('/invitations/accept')).toHaveLength(1))
  })

  it('shows the card skeleton while the invitation is being checked', async () => {
    const pending = deferred<ResolveInvitationResponse>()
    apiRequest.mockReturnValue(pending.promise)
    renderPage()

    expect(await screen.findByRole('status')).toHaveTextContent('Перевіряємо запрошення…')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()

    pending.resolve(resolved())

    expect(await screen.findByRole('button', { name: 'Прийняти дружбу' })).toBeInTheDocument()
    expect(screen.queryByText('Перевіряємо запрошення…')).not.toBeInTheDocument()
  })

  it('names the inviter with the handle on the invitation card', async () => {
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Запрошує вас у друзі' })).toBeInTheDocument()
    expect(screen.getByText('@marta')).toBeInTheDocument()
    expect(screen.getByText(/Марта запрошує вас до BookSwap/)).toBeInTheDocument()
  })

  it('locks both actions while accepting and sends one request for a double click', async () => {
    const pending = deferred<AcceptInvitationResponse>()
    answerAccept(() => pending.promise)
    renderPage()
    const user = userEvent.setup()

    await user.dblClick(await screen.findByRole('button', { name: 'Прийняти дружбу' }))

    const busy = await screen.findByRole('button', { name: 'Приймаємо…' })

    expect(busy).toBeDisabled()
    expect(busy).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('button', { name: 'Не зараз' })).toBeDisabled()
    expect(calls('/invitations/accept')).toHaveLength(1)

    pending.resolve(acceptedAnswer)

    expect(await screen.findByRole('heading', { name: 'Дружбу підтверджено' })).toBeInTheDocument()
    expect(calls('/invitations/accept')).toHaveLength(1)
    expect(calls('/invitations/accept')[0]?.[1]).toEqual(
      expect.objectContaining({ method: 'POST', body: { token: 'tok-123' } }),
    )
  })

  it('moves the focus to what the click led to', async () => {
    answerAccept(() => Promise.resolve(acceptedAnswer))
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Прийняти дружбу' }))

    expect(await screen.findByRole('heading', { name: 'Дружбу підтверджено' })).toHaveFocus()
  })

  it('«Не зараз» moves the focus to «Дружбу не створено»', async () => {
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Не зараз' }))

    expect(screen.getByRole('heading', { name: 'Дружбу не створено' })).toHaveFocus()
  })

  it('accept success links to the inviter library and the catalog', async () => {
    renderPage()
    answerAccept(() => Promise.resolve(acceptedAnswer))
    await userEvent.click(await screen.findByRole('button', { name: 'Прийняти дружбу' }))

    expect(await screen.findByRole('heading', { name: 'Дружбу підтверджено' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Переглянути бібліотеку' })).toHaveAttribute(
      'href',
      '/u/marta',
    )
    expect(screen.getByRole('link', { name: 'Доступні від друзів' })).toHaveAttribute(
      'href',
      '/catalog',
    )
  })

  it('«Не зараз» creates nothing', async () => {
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Не зараз' }))

    expect(screen.getByRole('heading', { name: 'Дружбу не створено' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'До друзів' })).toHaveAttribute('href', '/friends')
    expect(calls('/invitations/accept')).toHaveLength(0)
  })

  it('already friends: no accept button', async () => {
    apiRequest.mockResolvedValue(resolved({ relation: 'FRIENDS' }))
    renderPage()

    expect(await screen.findByText(/Ви вже друзі/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Прийняти дружбу' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Відкрити бібліотеку' })).toHaveAttribute(
      'href',
      '/u/marta',
    )
  })

  it.each([
    ['EXPIRED', /Строк дії/],
    ['REVOKED', /відкликано/],
    ['EXHAUSTED', /Запрошення вже використано/],
    ['SELF', /Це ваше запрошення/],
    ['ALREADY_ACCEPTED', /Запрошення вже прийнято/],
  ] as const)('%s shows its message and no accept button', async (state, message) => {
    apiRequest.mockResolvedValue(resolved({ state }))
    renderPage()

    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Прийняти дружбу' })).not.toBeInTheDocument()
  })

  it('an invitation accepted once claims a friendship only while there is one', async () => {
    apiRequest.mockResolvedValue(resolved({ state: 'ALREADY_ACCEPTED', relation: 'FRIENDS' }))
    renderPage()

    expect(
      await screen.findByRole('heading', { name: 'Ви вже прийняли це запрошення' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Друзі')).toBeInTheDocument()
  })

  it('an invitation accepted once, friendship gone since: no «Друзі», the profile instead', async () => {
    apiRequest.mockResolvedValue(resolved({ state: 'ALREADY_ACCEPTED', relation: 'NONE' }))
    renderPage()

    expect(
      await screen.findByRole('heading', { name: 'Запрошення вже прийнято' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Друзі')).not.toBeInTheDocument()
    expect(screen.queryByText(/Дружба вже є/)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Відкрити профіль' })).toHaveAttribute(
      'href',
      '/u/marta',
    )
  })

  it('INVITE_INVALID from resolve is a generic «недійсне»', async () => {
    apiRequest.mockRejectedValue(apiError('INVITE_INVALID', 404))
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Запрошення недійсне' })).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('a failed check offers a retry that asks resolve again, and accepts nothing', async () => {
    apiRequest.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    renderPage()

    const alert = await screen.findByRole('alert')

    expect(alert).toHaveTextContent('Не вдалося перевірити запрошення')
    expect(alert).toHaveTextContent('Не вдалося звʼязатися з API')

    await userEvent.click(screen.getByRole('button', { name: 'Спробувати ще раз' }))

    expect(await screen.findByRole('button', { name: 'Прийняти дружбу' })).toBeInTheDocument()
    expect(calls('/invitations/resolve')).toHaveLength(2)
    expect(calls('/invitations/accept')).toHaveLength(0)
  })

  it('the retry draws the check while resolve is asked again', async () => {
    const again = deferred<ResolveInvitationResponse>()
    apiRequest.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    renderPage()
    const retry = await screen.findByRole('button', { name: 'Спробувати ще раз' })
    apiRequest.mockReturnValue(again.promise)
    await userEvent.click(retry)

    expect(await screen.findByText('Перевіряємо запрошення…')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    again.resolve(resolved())

    expect(await screen.findByRole('heading', { name: 'Запрошує вас у друзі' })).toHaveFocus()
  })

  it('accept without an answer: the retry finds out the current state before anything else', async () => {
    let resolveAnswer = resolved()
    apiRequest.mockImplementation((path: string) =>
      path === '/invitations/accept'
        ? Promise.reject(new TypeError('Failed to fetch'))
        : Promise.resolve(resolveAnswer),
    )
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Прийняти дружбу' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Не вдалося дізнатися, чи прийнято запрошення',
    )

    // The friendship was created after all; only the answer was lost.
    resolveAnswer = resolved({ state: 'ALREADY_ACCEPTED', relation: 'FRIENDS' })
    await userEvent.click(screen.getByRole('button', { name: 'Перевірити ще раз' }))

    expect(
      await screen.findByRole('heading', { name: 'Ви вже прийняли це запрошення' }),
    ).toHaveFocus()
    expect(calls('/invitations/resolve')).toHaveLength(2)
    expect(calls('/invitations/accept')).toHaveLength(1)
  })

  it('accept without an answer, nothing created: the offer is back, and only a click accepts', async () => {
    let failAccept = true
    apiRequest.mockImplementation((path: string) => {
      if (path !== '/invitations/accept') return Promise.resolve(resolved())

      return failAccept
        ? Promise.reject(apiError('INTERNAL_ERROR', 500))
        : Promise.resolve(acceptedAnswer)
    })
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Прийняти дружбу' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Перевірити ще раз' }))

    expect(await screen.findByRole('button', { name: 'Прийняти дружбу' })).toBeEnabled()
    expect(calls('/invitations/accept')).toHaveLength(1)

    failAccept = false
    await userEvent.click(screen.getByRole('button', { name: 'Прийняти дружбу' }))

    expect(await screen.findByRole('heading', { name: 'Дружбу підтверджено' })).toBeInTheDocument()
    expect(calls('/invitations/accept')).toHaveLength(2)
  })

  it('a failed session check retries the session, not the invitation', async () => {
    sessionState = { status: 'error', message: 'Не вдалося звʼязатися з API' }
    renderPage()

    expect(screen.getByRole('alert')).toHaveTextContent('Не вдалося перевірити вхід')
    await userEvent.click(screen.getByRole('button', { name: 'Спробувати ще раз' }))

    expect(reloadSession).toHaveBeenCalledTimes(1)
    expect(apiRequest).not.toHaveBeenCalled()
  })

  it('a 410 on accept turns into the matching terminal message', async () => {
    renderPage()
    answerAccept(() => Promise.reject(apiError('INVITE_EXPIRED', 410)))
    await userEvent.click(await screen.findByRole('button', { name: 'Прийняти дружбу' }))

    expect(await screen.findByText(/Строк дії/)).toBeInTheDocument()
  })

  it('no token anywhere: explains instead of calling the API', async () => {
    open('')
    renderPage()

    expect(await screen.findByText(/немає запрошення/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'На головну' })).toHaveAttribute('href', '/')
    expect(apiRequest).not.toHaveBeenCalled()
  })

  it('never renders the raw token', async () => {
    const { container } = renderPage()
    await screen.findByRole('button', { name: 'Прийняти дружбу' })

    expect(container.innerHTML).not.toContain('tok-123')
  })
})
