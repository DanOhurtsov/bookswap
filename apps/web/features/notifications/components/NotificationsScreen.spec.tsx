/** @jest-environment jsdom */

import '@testing-library/jest-dom'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Notification, NotificationPreferencesResponse } from '@bookswap/shared'
import { ApiRequestError } from '@/app/lib/api'
import { withQueryClient } from '@/app/lib/test-query-client'
import type { SessionState } from '@/app/lib/use-session'
import { NavBarNotifications } from '@/components/NavBar/NavBarNotifications'
import {
  MARTA,
  createFakeServer,
  friendRequested,
  pendingRequest,
  type FakeServer,
} from '@/features/friend-requests/friend-requests.test-helpers'
import { NotificationsScreen } from './NotificationsScreen'

jest.mock('@/app/lib/api', () => {
  const actual = jest.requireActual<typeof import('@/app/lib/api')>('@/app/lib/api')

  return { ...actual, apiRequest: jest.fn() }
})

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}))

const mockSession: SessionState = {
  status: 'authenticated',
  user: {
    id: 'user-me',
    email: 'me@example.com',
    emailVerified: true,
    displayName: 'Я',
    handle: 'reader',
    city: null,
    avatarUrl: null,
    bio: null,
    libraryVisibility: 'FRIENDS',
    showHolderNames: false,
    friendsOfFriendsAccess: false,
    loanRequestsPaused: false,
    defaultLoanTermDays: null,
    ownerDueReminders: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  features: { guestLoans: true },
}

jest.mock('@/app/lib/use-session', () => ({ useSession: () => ({ state: mockSession }) }))

const { apiRequest } = jest.requireMock<{ apiRequest: jest.Mock }>('@/app/lib/api')

const martaRequest = pendingRequest(MARTA, 'friendship-marta')

const LOAN_REQUESTED: Notification = {
  id: 'n-request',
  type: 'LOAN_REQUESTED',
  payload: { loanId: 'loan-1', copyId: 'copy-1', actorId: 'user-2' },
  readAt: null,
  createdAt: '2026-10-02T12:00:00.000Z',
}

const GUEST_RECEIVED: Notification = {
  id: 'n-guest',
  type: 'GUEST_LOAN_RECEIVED',
  payload: { loanId: 'loan-g', copyId: 'copy-g', confirmationId: 'conf-g' },
  readAt: null,
  createdAt: '2026-10-02T11:00:00.000Z',
}

const LOAN_APPROVED_READ: Notification = {
  id: 'n-approved',
  type: 'LOAN_APPROVED',
  payload: { loanId: 'loan-2', copyId: 'copy-2', actorId: 'user-2' },
  readAt: '2026-10-01T12:00:00.000Z',
  createdAt: '2026-10-01T11:00:00.000Z',
}

const PREFERENCES: NotificationPreferencesResponse = {
  preferences: [],
  channels: {
    inApp: { configured: true, connected: true, available: true },
    email: {
      configured: true,
      connected: true,
      available: true,
      address: 'me@example.com',
      verified: true,
    },
    telegram: { configured: true, connected: false, available: false },
  },
}

let server: FakeServer
let preferencesFail: boolean
let listFailures: number

/** The friend-request fake API, plus the two reads it does not know: preferences and a failing list. */
function serve(notifications: Notification[]): void {
  server = createFakeServer({ notifications, incoming: [martaRequest] })
  apiRequest.mockImplementation(async (path: string, options?: { method?: string }) => {
    if (path === '/me/notification-preferences') {
      server.calls.push(`GET ${path}`)
      if (preferencesFail)
        throw new ApiRequestError(500, { code: 'INTERNAL_ERROR', message: 'Збій' })

      return PREFERENCES
    }

    if (
      path.startsWith('/me/notifications') &&
      (options?.method ?? 'GET') === 'GET' &&
      listFailures > 0
    ) {
      listFailures -= 1
      throw new ApiRequestError(503, { code: 'INTERNAL_ERROR', message: 'Сервер недоступний' })
    }

    return server.handle(path, options)
  })
}

/** The navbar is on every page: the bell is the other reader that must follow the page. */
function renderScreen() {
  return render(
    withQueryClient(
      <>
        <NavBarNotifications />
        <NotificationsScreen />
      </>,
    ),
  )
}

function rowOf(label: string): HTMLElement {
  const row = screen.getByText(label).closest('li')

  if (row === null) throw new Error(`Немає рядка «${label}»`)

  return row
}

const readCalls = (id: string) => server.count(`PATCH /me/notifications/${id}/read`)

// Links lead nowhere in jsdom; the page's own click handler still runs before the default is stopped.
const stopNavigation = (event: MouseEvent) => event.preventDefault()

beforeEach(() => {
  apiRequest.mockReset()
  preferencesFail = false
  listFailures = 0
  document.addEventListener('click', stopNavigation)
})

afterEach(() => {
  document.removeEventListener('click', stopNavigation)
})

describe('NotificationsScreen: відкриття позначає прочитаним', () => {
  it('клік на заголовок непрочитаного: веде до запиту, один PATCH, дзвіночок і рядок оновлюються', async () => {
    const user = userEvent.setup()

    serve([LOAN_REQUESTED, GUEST_RECEIVED, LOAN_APPROVED_READ])
    renderScreen()

    const title = await screen.findByRole('link', { name: 'У вас просять книжку' })

    expect(title).toHaveAttribute('href', '/loans?loanId=loan-1')
    expect(rowOf('У вас просять книжку')).toHaveTextContent('Непрочитане')

    await user.click(title)

    expect(
      await screen.findByRole('button', { name: 'Відкрити сповіщення: 1 непрочитаних' }),
    ).toBeVisible()
    await waitFor(() => expect(rowOf('У вас просять книжку')).not.toHaveTextContent('Непрочитане'))
    expect(readCalls('n-request')).toBe(1)
    expect(screen.getByText('Непрочитаних: 1')).toBeVisible()
  })

  it('гостьова відповідь веде до запиту підтвердження й так само стає прочитаною', async () => {
    const user = userEvent.setup()

    serve([GUEST_RECEIVED])
    renderScreen()

    const title = await screen.findByRole('link', { name: 'Гість підтвердив отримання книжки' })

    expect(title).toHaveAttribute('href', '/loans/guest?confirmationId=conf-g')

    await user.click(title)

    await waitFor(() => expect(readCalls('n-guest')).toBe(1))
  })

  it('показує, що на запит уже відповіли, і прибирає «Відповісти»', async () => {
    serve([{ ...LOAN_REQUESTED, requestStatus: 'answered', readAt: LOAN_REQUESTED.createdAt }])
    renderScreen()

    await screen.findByText('На запит уже надано відповідь.')

    const row = rowOf('У вас просять книжку')
    expect(within(row).queryByRole('link', { name: 'Відповісти' })).not.toBeInTheDocument()
    expect(row).not.toHaveTextContent('чекає на відповідь')
    expect(row).not.toHaveTextContent('Непрочитане')
  })

  it('«Відповісти» — той самий перехід і те саме позначення; після прочитання лишається, без другого PATCH', async () => {
    const user = userEvent.setup()

    serve([LOAN_REQUESTED])
    renderScreen()

    const answer = await screen.findByRole('link', { name: 'Відповісти' })

    expect(answer).toHaveAttribute('href', '/loans?loanId=loan-1')

    await user.click(answer)

    await waitFor(() => expect(readCalls('n-request')).toBe(1))
    await waitFor(() => expect(rowOf('У вас просять книжку')).not.toHaveTextContent('Непрочитане'))
    expect(
      within(rowOf('У вас просять книжку')).getByRole('link', { name: 'Відповісти' }),
    ).toHaveAttribute('href', '/loans?loanId=loan-1')

    await user.click(
      within(rowOf('У вас просять книжку')).getByRole('link', { name: 'Відповісти' }),
    )

    expect(readCalls('n-request')).toBe(1)
  })

  it('«Усі» після «Позначити все прочитаним»: рядок прочитаний, «Відповісти» з тим самим href, повторне відкриття без PATCH', async () => {
    const user = userEvent.setup()

    serve([LOAN_REQUESTED, LOAN_APPROVED_READ])
    renderScreen()

    await screen.findByText('У вас просять книжку')
    expect(screen.getByRole('button', { name: 'Усі' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Позначити все прочитаним' }))

    await waitFor(() => expect(rowOf('У вас просять книжку')).not.toHaveTextContent('Непрочитане'))
    expect(server.count('POST /me/notifications/read-all')).toBe(1)

    const row = rowOf('У вас просять книжку')

    expect(within(row).getByRole('link', { name: 'Відповісти' })).toHaveAttribute(
      'href',
      '/loans?loanId=loan-1',
    )

    await user.click(within(row).getByRole('link', { name: 'Відповісти' }))
    await user.click(within(row).getByRole('link', { name: 'У вас просять книжку' }))

    expect(readCalls('n-request')).toBe(0)
  })

  it('прочитане відкривається без зайвого PATCH; рядок без посилання має окрему дію', async () => {
    const user = userEvent.setup()

    serve([LOAN_APPROVED_READ, friendRequested('n-marta', martaRequest)])
    renderScreen()

    await user.click(await screen.findByRole('link', { name: 'Ваше прохання погодили' }))

    expect(server.calls.filter((call) => call.startsWith('PATCH'))).toEqual([])
    expect(
      within(rowOf('Ваше прохання погодили')).queryByRole('button', {
        name: 'Позначити прочитаним',
      }),
    ).not.toBeInTheDocument()
    expect(
      within(rowOf('Новий запит у друзі')).queryByRole('link', { name: 'Новий запит у друзі' }),
    ).not.toBeInTheDocument()

    await user.click(
      within(rowOf('Новий запит у друзі')).getByRole('button', { name: 'Позначити прочитаним' }),
    )

    await waitFor(() => expect(readCalls('n-marta')).toBe(1))
    expect(await screen.findByText('Усе прочитано')).toBeVisible()
  })
})

describe('NotificationsScreen: фільтри', () => {
  it('тип і «Лише непрочитані» діють разом; «Позначити все прочитаним» — для всіх, а не для видимих', async () => {
    const user = userEvent.setup()

    serve([
      LOAN_REQUESTED,
      GUEST_RECEIVED,
      LOAN_APPROVED_READ,
      friendRequested('n-marta', martaRequest),
    ])
    renderScreen()

    const loans = await screen.findByRole('button', { name: 'Позики' })

    await user.click(loans)

    expect(loans).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Усі' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Гість підтвердив отримання книжки')).toBeVisible()
    expect(screen.getByText('Ваше прохання погодили')).toBeVisible()
    expect(screen.queryByText('У вас просять книжку')).not.toBeInTheDocument()
    expect(screen.queryByText('Новий запит у друзі')).not.toBeInTheDocument()
    // The count is the API's, not the visible list's.
    expect(screen.getByText('Непрочитаних: 3')).toBeVisible()

    await user.click(screen.getByRole('switch', { name: 'Лише непрочитані' }))

    expect(await screen.findByText('Гість підтвердив отримання книжки')).toBeVisible()
    expect(screen.queryByText('Ваше прохання погодили')).not.toBeInTheDocument()
    expect(server.count('GET /me/notifications?unread=true')).toBeGreaterThan(0)

    await user.click(screen.getByRole('button', { name: 'Позначити все прочитаним' }))

    expect(await screen.findByRole('heading', { name: 'Усе прочитано' })).toBeVisible()
    expect(server.count('POST /me/notifications/read-all')).toBe(1)
    expect(server.state.notifications.every((item) => item.readAt !== null)).toBe(true)
    expect(await screen.findByRole('button', { name: 'Відкрити сповіщення' })).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Показати всі' }))

    expect(await screen.findByText('Ваше прохання погодили')).toBeVisible()
    expect(screen.getByRole('switch', { name: 'Лише непрочитані' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
    expect(screen.getByRole('button', { name: 'Позики' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('тип без сповіщень: «Тут поки порожньо» і «Показати всі» повертає «Усі»', async () => {
    const user = userEvent.setup()

    serve([LOAN_APPROVED_READ])
    renderScreen()

    await user.click(await screen.findByRole('button', { name: 'Друзі' }))

    expect(screen.getByRole('heading', { name: 'Тут поки порожньо' })).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Показати всі' }))

    expect(screen.getByRole('button', { name: 'Усі' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Ваше прохання погодили')).toBeVisible()
  })
})

describe('NotificationsScreen: стани', () => {
  it('«Назад» перед заголовком веде на головну', async () => {
    serve([LOAN_REQUESTED])
    renderScreen()

    const back = await screen.findByRole('link', { name: 'Назад' })
    const title = screen.getByRole('heading', { name: 'Сповіщення', level: 1 })

    expect(back).toHaveAttribute('href', '/')
    expect(back.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('групує за днями під заголовками', async () => {
    serve([LOAN_REQUESTED, LOAN_APPROVED_READ])
    renderScreen()

    await screen.findByText('У вас просять книжку')

    // Both are older than yesterday on any real clock running this test.
    const earlier = screen.getByRole('region', { name: 'Раніше' })

    expect(within(earlier).getAllByRole('listitem')).toHaveLength(2)
  })

  it('помилка списку показується з повтором; повтор завантажує список', async () => {
    const user = userEvent.setup()

    listFailures = 1
    serve([LOAN_REQUESTED])
    render(withQueryClient(<NotificationsScreen />))

    const alert = await screen.findByRole('alert')

    expect(alert).toHaveTextContent('Не вдалося завантажити сповіщення')

    await user.click(within(alert).getByRole('button', { name: 'Спробувати ще раз' }))

    expect(await screen.findByText('У вас просять книжку')).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('«Куди надсилаємо» показує справжні канали', async () => {
    serve([LOAN_REQUESTED])
    renderScreen()

    const card = await screen.findByRole('complementary', { name: 'Куди надсилаємо' })

    await waitFor(() => expect(within(card).getByText('У застосунку')).toBeVisible())
    expect(within(card).getByText('Пошта').nextElementSibling).toHaveTextContent('Частково')
    expect(within(card).getByText('Telegram').nextElementSibling).toHaveTextContent('Не підключено')
  })

  it('відмова налаштувань не блокує список і не стає помилкою сторінки', async () => {
    const user = userEvent.setup()

    preferencesFail = true
    serve([LOAN_REQUESTED])
    renderScreen()

    expect(await screen.findByText('У вас просять книжку')).toBeVisible()

    const card = screen.getByRole('complementary', { name: 'Куди надсилаємо' })

    expect(await within(card).findByText('Не вдалося завантажити канали.')).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Позначити все прочитаним' })).toBeEnabled()

    preferencesFail = false
    await user.click(within(card).getByRole('button', { name: 'Оновити' }))

    expect(await within(card).findByText('У застосунку')).toBeVisible()
  })
})
