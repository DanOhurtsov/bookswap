/** @jest-environment jsdom */

import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'
import { focusManager } from '@tanstack/react-query'
import type { CopyHistoryResponse } from '@bookswap/shared'
import { ApiRequestError } from '@/app/lib/api'
import { createTestQueryClient, withQueryClient } from '@/app/lib/test-query-client'
import {
  anonymousEntry,
  guestEntry,
  historyResponse,
  namedEntry,
  OWNER,
  VIRA,
} from '../copy-history.test-helpers'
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

    // The page's name stands from the first frame; the book comes with the history.
    expect(await within(head()).findByRole('link', { name: 'Тигролови' })).toHaveAttribute(
      'href',
      '/works/work-1',
    )
    expect(
      screen.getByRole('heading', { level: 1, name: 'Історія примірника' }),
    ).toBeInTheDocument()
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
    expect(screen.getByText(/Повернено вчасно · Віра Мельник/)).toBeInTheDocument()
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

    expect(await screen.findByText(/Повернено вчасно · Віра Мельник/)).toBeInTheDocument()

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
    expect(screen.getByRole('status')).toHaveTextContent('Завантажую історію…')
    await waitFor(() => {
      expect(requestsTo(HISTORY_PATH)).toBe(2)
    })

    act(() => {
      next.give(historyResponse([anonymousEntry()]))
    })

    expect(await screen.findByText('Повернено вчасно')).toBeInTheDocument()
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

describe('хронологія та підсумок', () => {
  const returned = namedEntry()
  const rejected = namedEntry({
    loanId: 'loan-rejected',
    status: 'REJECTED',
    requestedAt: '2026-10-10T09:00:00.000Z',
    respondedAt: '2026-10-12T09:00:00.000Z',
    handedAt: null,
    returnedAt: null,
    dueAt: null,
  })
  const guest = guestEntry()

  const stats = () => screen.getByRole('list', { name: 'Підсумок' })

  it('події за роками, новіші зверху; позика веде на свою сторінку власнику', async () => {
    renderScreen(historyResponse([guest, returned, rejected]))

    expect(
      (await screen.findAllByRole('heading', { level: 2 })).map((heading) => heading.textContent),
    ).toEqual(['2026', '2025'])
    expect(
      // jsdom puts a space before the comma that browsers do not; the dates are in the name either way.
      screen.getByRole('link', {
        name: /^Повернено вчасно · Віра Мельник ?, 02\.06\.26 — 28\.06\.26$/,
      }),
    ).toHaveAttribute('href', '/loans?loanId=loan-1&role=owner')
    expect(screen.getByText('Запит відхилено · Віра Мельник')).toBeInTheDocument()
  })

  it('гостьова позика: без імені й посилання, але з джерелом підтвердження', async () => {
    renderScreen(historyResponse([guest]))

    const title = await screen.findByText('Гостьова позика')

    expect(title.closest('a')).toBeNull()
    expect(
      screen.getByText('Повернено вчасно · 19 днів · джерело: підтверджено гостем'),
    ).toBeInTheDocument()
  })

  it('анонімна історія друга: жодного імені й жодного посилання на позику', async () => {
    mockSessionState = { status: 'authenticated', user: { id: 'friend-3', name: 'Друг' } }
    renderScreen(historyResponse([anonymousEntry(), guest]), NOT_OWN)

    expect(await screen.findByText('Повернено вчасно')).toBeInTheDocument()
    expect(screen.queryByText(new RegExp(VIRA.displayName))).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Повернено|Гостьова/ })).not.toBeInTheDocument()
  })

  it('«Позики» лишає фактичні передачі, а підсумок рахує все, як і раніше', async () => {
    const user = userEvent.setup()

    renderScreen(historyResponse([guest, returned, rejected]))

    const summary = within(await screen.findByRole('list', { name: 'Підсумок' })).getAllByRole(
      'listitem',
    )
    const before = summary.map((item) => item.textContent)

    expect(before[0]).toBe('2позики з передачею книжки')

    await user.click(screen.getByRole('button', { name: 'Позики' }))

    expect(screen.getByRole('button', { name: 'Позики' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Усі події' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(screen.queryByText('Запит відхилено · Віра Мельник')).not.toBeInTheDocument()
    expect(screen.getByText('Гостьова позика')).toBeInTheDocument()
    expect(
      within(stats())
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(before)
  })

  it('фільтра «Зміни примірника» немає: таких даних відповідь не містить', async () => {
    renderScreen(historyResponse([returned]))

    const chips = await screen.findByRole('group', { name: 'Тип подій' })

    expect(
      within(chips)
        .getAllByRole('button')
        .map((chip) => chip.textContent),
    ).toEqual(['Усі події', 'Позики'])
  })
})

describe('стани й доступність', () => {
  it('поки перевіряється сесія — скелетон із назвою сторінки й повідомленням для читача екрана', () => {
    mockSessionState = { status: 'loading' }
    renderScreen(historyResponse())

    expect(
      screen.getByRole('heading', { level: 1, name: 'Історія примірника' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Завантажую історію…')
  })

  it('поки йде історія — той самий скелетон, і жодної вигаданої книжки', () => {
    mockApiRequest.mockImplementation(() => new Promise(() => undefined))
    render(withQueryClient(<CopyHistoryScreen copyId="copy-1" />))

    expect(screen.getByRole('status')).toHaveTextContent('Завантажую історію…')
    expect(screen.queryByRole('list', { name: 'Підсумок' })).not.toBeInTheDocument()
  })

  it('порожня історія: пояснення й нулі, без події «Додано»', async () => {
    renderScreen(historyResponse())

    expect(
      await screen.findByText(
        'Цей примірник ще нікому не позичали. Тут з’являться всі позики й запити.',
      ),
    ).toBeInTheDocument()
    expect(
      within(screen.getByRole('list', { name: 'Підсумок' })).getAllByRole('listitem')[0],
    ).toHaveTextContent('0позик з передачею книжки')
    expect(screen.queryByText(/Додано/)).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument()
  })

  it('збій історії: «Спробувати ще раз» читає історію знову й повертає фокус на назву', async () => {
    const user = userEvent.setup()
    let failing = true

    mockApiRequest.mockImplementation(async (path: string): Promise<unknown> => {
      if (path === OWN_BOOK_PATH) return OWN
      if (path !== HISTORY_PATH) throw new Error(`Немає фейкової відповіді для ${path}`)
      if (failing) throw new Error('мережа')

      return historyResponse([namedEntry()])
    })
    render(withQueryClient(<CopyHistoryScreen copyId="copy-1" />))

    const alert = await screen.findByRole('alert')

    expect(
      within(alert).getByRole('heading', { name: 'Не вдалося завантажити історію' }),
    ).toBeInTheDocument()
    expect(alert).toHaveTextContent('Перевірте з’єднання і спробуйте ще раз.')

    failing = false
    await user.click(within(alert).getByRole('button', { name: 'Спробувати ще раз' }))

    expect(await screen.findByText(/Повернено вчасно · Віра Мельник/)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(mockApiRequest.mock.calls.filter(([path]) => path === HISTORY_PATH)).toHaveLength(2)
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Історія примірника' })).toHaveFocus()
    })
  })

  it('404 — «не знайдено», і повтор не пропонується: це відповідь, а не збій', async () => {
    renderScreen(notFound('Примірника не знайдено'), NOT_OWN)

    const alert = await screen.findByRole('alert')

    expect(
      within(alert).getByRole('heading', { name: 'Примірника не знайдено' }),
    ).toBeInTheDocument()
    expect(within(alert).queryByRole('button')).not.toBeInTheDocument()
  })

  it('403 — слова сервера, без повтору', async () => {
    renderScreen(
      new ApiRequestError(403, {
        code: 'FORBIDDEN',
        message: 'Історія цього примірника доступна лише власнику та його друзям',
      }),
      NOT_OWN,
    )

    const alert = await screen.findByRole('alert')

    expect(within(alert).getByRole('heading', { name: 'Історія недоступна' })).toBeInTheDocument()
    expect(within(alert).queryByRole('button')).not.toBeInTheDocument()
  })

  it('збій сесії пропонує і повтор перевірки, і вхід із поверненням сюди', () => {
    mockSessionState = { status: 'error', message: 'API недоступний' }
    renderScreen(historyResponse())

    const alert = screen.getByRole('alert')

    expect(
      within(alert).getByRole('heading', { name: 'Не вдалося перевірити вхід' }),
    ).toBeInTheDocument()
    expect(within(alert).getByRole('link', { name: 'Увійти' })).toHaveAttribute(
      'href',
      `/login?returnTo=${encodeURIComponent(HISTORY_PATH)}`,
    )
  })

  it('зміна фільтра звучить для читача екрана: що показано і скільки', async () => {
    const user = userEvent.setup()
    const rejected = namedEntry({
      loanId: 'loan-rejected',
      status: 'REJECTED',
      handedAt: null,
      returnedAt: null,
      dueAt: null,
    })

    renderScreen(historyResponse([namedEntry(), rejected]))

    expect(await screen.findByText('Усі події: 2 події')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Позики' }))

    expect(screen.getByText('Позики: 1 подія')).toHaveAttribute('aria-live', 'polite')
  })

  it('«Позики» без жодної передачі пояснюють, де решта подій', async () => {
    const user = userEvent.setup()
    const requested = namedEntry({
      status: 'REQUESTED',
      respondedAt: null,
      handedAt: null,
      returnedAt: null,
      dueAt: null,
    })

    renderScreen(historyResponse([requested]))
    await user.click(await screen.findByRole('button', { name: 'Позики' }))

    expect(
      screen.getByText('Книжку ще не передавали. Запити й записи — в «Усіх подіях».'),
    ).toBeInTheDocument()
  })
})
