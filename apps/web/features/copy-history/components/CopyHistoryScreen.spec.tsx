/** @jest-environment jsdom */

import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'
import { focusManager } from '@tanstack/react-query'
import type { CopyHistoryResponse } from '@bookswap/shared'
import { ApiRequestError } from '@/app/lib/api'
import { createTestQueryClient, withQueryClient } from '@/app/lib/test-query-client'
import { historyResponse, namedEntry, OWNER } from '../copy-history.test-helpers'
import { CopyHistoryScreen } from './CopyHistoryScreen'

jest.mock('@/app/lib/api', () => {
  const actual = jest.requireActual<typeof import('@/app/lib/api')>('@/app/lib/api')

  return { ...actual, apiRequest: jest.fn() }
})

const SIGNED_IN = { status: 'authenticated', user: { id: OWNER.id, name: 'Дана' } } as const

type SessionStub = { status: string; message?: string; user?: { id: string; name: string } }

let mockSessionState: SessionStub = SIGNED_IN
const mockReloadSession = jest.fn()

jest.mock('@/app/lib/use-session', () => ({
  useSession: () => ({ state: mockSessionState, reload: mockReloadSession, setUser: jest.fn() }),
}))

const mockReplace = jest.fn()

jest.mock('next/navigation', () => ({
  usePathname: () => '/copies/copy-1/history',
  useRouter: () => ({ push: jest.fn(), replace: mockReplace }),
}))

const { apiRequest: mockApiRequest } = jest.requireMock<{ apiRequest: jest.Mock }>('@/app/lib/api')

const HISTORY_PATH = '/copies/copy-1/history'
const OWN_BOOK_PATH = '/me/library/copies/copy-1'

type Answer = unknown | Error

/** Every request the page sends, answered from this table; anything else fails the test. */
function serve(answers: Record<string, Answer>): void {
  mockApiRequest.mockImplementation(async (path: string): Promise<unknown> => {
    if (!(path in answers)) throw new Error(`Немає фейкової відповіді для ${path}`)

    const answer = answers[path]

    if (answer instanceof Error) throw answer

    return answer
  })
}

const notFound = (message: string) => new ApiRequestError(404, { code: 'NOT_FOUND', message })

/** The owner's own read answers: the copy is theirs. Its body is not what the history page reads. */
const OWN = { copy: { id: 'copy-1' } }
const NOT_OWN = notFound('Примірника не знайдено')

function renderScreen(history: CopyHistoryResponse | Error, ownBook: Answer = OWN) {
  serve({ [HISTORY_PATH]: history, [OWN_BOOK_PATH]: ownBook })

  return render(withQueryClient(<CopyHistoryScreen copyId="copy-1" />))
}

const head = () => screen.getByRole('region', { name: 'Історія примірника' })

const requestsTo = (path: string) =>
  mockApiRequest.mock.calls.filter(([requested]) => requested === path).length

/** An answer the test gives when it chooses, to see the page before it comes. */
function heldBack<T>(): { promise: Promise<T>; give: (value: T) => void } {
  let give: (value: T) => void = () => undefined
  const promise = new Promise<T>((resolve) => {
    give = resolve
  })

  return { promise, give: (value) => give(value) }
}

afterEach(() => {
  focusManager.setFocused(undefined)
})

beforeEach(() => {
  mockApiRequest.mockReset()
  mockReplace.mockReset()
  mockReloadSession.mockReset()
  mockSessionState = SIGNED_IN
  window.history.replaceState({}, '', HISTORY_PATH)
})

describe('заголовок і навігація', () => {
  it('показує назву, автора й видання, а твір лишається посиланням', async () => {
    renderScreen(historyResponse([namedEntry()]))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Історія примірника' }),
    ).toBeInTheDocument()
    expect(within(head()).getByRole('link', { name: 'Тигролови' })).toHaveAttribute(
      'href',
      '/works/work-1',
    )
    expect(head()).toHaveTextContent('Тигролови · Іван Багряний')
    expect(head()).toHaveTextContent('Фоліо, 2022 · тверда')
  })

  it('власний примірник: «Сторінка примірника» і шлях через полицю', async () => {
    renderScreen(historyResponse([namedEntry()]))

    expect(await screen.findByRole('link', { name: 'Сторінка примірника' })).toHaveAttribute(
      'href',
      '/library/copy-1',
    )

    const trail = screen.getByRole('navigation', { name: 'Навігація' })

    expect(within(trail).getByRole('link', { name: 'Моя бібліотека' })).toHaveAttribute(
      'href',
      '/library',
    )
    expect(within(trail).getByRole('link', { name: 'Тигролови' })).toHaveAttribute(
      'href',
      '/library/copy-1',
    )
  })

  it('чужий примірник (404 на власне читання): ні сторінки примірника, ні чужої полиці', async () => {
    renderScreen(historyResponse([namedEntry()]), NOT_OWN)

    const trail = await screen.findByRole('navigation', { name: 'Навігація' })

    expect(within(trail).getByRole('link', { name: 'Тигролови' })).toHaveAttribute(
      'href',
      '/works/work-1',
    )
    expect(screen.queryByRole('link', { name: 'Моя бібліотека' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Сторінка примірника' })).not.toBeInTheDocument()
  })

  it('імена й позики не роблять примірник власним: вирішує лише власне читання', async () => {
    // A friend with names shown sees the owner and loans too — that proves nothing about ownership.
    renderScreen(historyResponse([namedEntry()]), NOT_OWN)

    expect(await screen.findByRole('navigation', { name: 'Навігація' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Сторінка примірника' })).not.toBeInTheDocument()
  })

  it('збій перевірки власника не вигадує відповіді: посилання не з’являється', async () => {
    renderScreen(historyResponse([namedEntry()]), new Error('мережа'))

    expect(await screen.findByRole('navigation', { name: 'Навігація' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Сторінка примірника' })).not.toBeInTheDocument()
  })

  it('повторна перевірка власника впала при 200 у кеші: обидва посилання власника зникають', async () => {
    renderScreen(historyResponse([namedEntry()]))

    expect(await screen.findByRole('link', { name: 'Сторінка примірника' })).toBeInTheDocument()

    serve({ [HISTORY_PATH]: historyResponse([namedEntry()]), [OWN_BOOK_PATH]: new Error('мережа') })
    // Back to the tab: the cached 200 is stale, so it is read again — and this time the read fails.
    act(() => {
      focusManager.setFocused(true)
    })

    await waitFor(() => {
      expect(screen.queryByRole('link', { name: 'Сторінка примірника' })).not.toBeInTheDocument()
    })
    expect(requestsTo(OWN_BOOK_PATH)).toBe(2)

    const trail = screen.getByRole('navigation', { name: 'Навігація' })

    expect(within(trail).getByRole('link', { name: 'Тигролови' })).toHaveAttribute(
      'href',
      '/works/work-1',
    )
    expect(screen.queryByRole('link', { name: 'Моя бібліотека' })).not.toBeInTheDocument()
    // The history is not read again and stays on screen: it never depended on the owner's answer.
    expect(screen.getByText(/Віра Мельник/)).toBeInTheDocument()
    expect(requestsTo(HISTORY_PATH)).toBe(1)
  })
})

describe('доступ', () => {
  it('гостя відправляє на вхід із поверненням сюди й нічого не читає', async () => {
    mockSessionState = { status: 'guest' }
    renderScreen(historyResponse())

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith(
        `/login?returnTo=${encodeURIComponent(HISTORY_PATH)}`,
      )
    })
    expect(screen.getByText('Потрібен вхід. Переадресовую…')).toBeInTheDocument()
    expect(mockApiRequest).not.toHaveBeenCalled()
  })

  it('історія й перевірка власника стартують разом — лише після підтвердження сесії', async () => {
    const client = createTestQueryClient()
    const page = () => withQueryClient(<CopyHistoryScreen copyId="copy-1" />, client)

    mockSessionState = { status: 'loading' }
    // Nothing answers: whatever is asked below was asked without waiting for anything else.
    mockApiRequest.mockImplementation(() => new Promise(() => undefined))

    const { rerender } = render(page())

    expect(mockApiRequest).not.toHaveBeenCalled()

    mockSessionState = SIGNED_IN
    rerender(page())

    await waitFor(() => {
      expect(requestsTo(HISTORY_PATH)).toBe(1)
    })
    expect(requestsTo(OWN_BOOK_PATH)).toBe(1)
  })

  it('інший акаунт на відкритій сторінці: стара історія зникає одразу, ту саму читає знову', async () => {
    const client = createTestQueryClient()
    const page = () => withQueryClient(<CopyHistoryScreen copyId="copy-1" />, client)

    serve({ [HISTORY_PATH]: historyResponse([namedEntry()]), [OWN_BOOK_PATH]: OWN })

    const { rerender } = render(page())

    expect(await screen.findByText(/Віра Мельник/)).toBeInTheDocument()

    // The next person's history is held back, so what the page shows before it comes is in sight.
    const next = heldBack<CopyHistoryResponse>()

    mockApiRequest.mockImplementation(async (path: string): Promise<unknown> => {
      if (path === HISTORY_PATH) return next.promise
      if (path === OWN_BOOK_PATH) throw NOT_OWN

      throw new Error(`Немає фейкової відповіді для ${path}`)
    })
    mockSessionState = { status: 'authenticated', user: { id: 'friend-3', name: 'Остап' } }
    rerender(page())

    expect(screen.queryByText(/Віра Мельник/)).not.toBeInTheDocument()
    expect(screen.getByText('Завантажую…')).toBeInTheDocument()
    await waitFor(() => {
      expect(requestsTo(HISTORY_PATH)).toBe(2)
    })

    act(() => {
      next.give(historyResponse())
    })

    expect(await screen.findByText('Цей примірник ще нікуди не їздив.')).toBeInTheDocument()
    expect(screen.queryByText(/Віра Мельник/)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Сторінка примірника' })).not.toBeInTheDocument()
  })

  it('404 історії показує відповідь сервера', async () => {
    renderScreen(notFound('Примірника не знайдено'), NOT_OWN)

    expect(await screen.findByText('Примірника не знайдено')).toBeInTheDocument()
  })

  it('403 історії показує відповідь сервера', async () => {
    renderScreen(
      new ApiRequestError(403, {
        code: 'FORBIDDEN',
        message: 'Історія цього примірника доступна лише власнику та його друзям',
      }),
      NOT_OWN,
    )

    expect(
      await screen.findByText('Історія цього примірника доступна лише власнику та його друзям'),
    ).toBeInTheDocument()
  })

  it('збій сесії — не «вийшли з акаунта»: повтор перевіряє сесію знову', async () => {
    mockSessionState = { status: 'error', message: 'API недоступний' }
    renderScreen(historyResponse())

    expect(screen.getByText('API недоступний')).toBeInTheDocument()
    expect(mockReplace).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Спробувати ще раз' }))

    expect(mockReloadSession).toHaveBeenCalledTimes(1)
  })
})
