/** @jest-environment jsdom */

import '@testing-library/jest-dom'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Me, NotificationChannels, NotificationPreferencesResponse } from '@bookswap/shared'
import type { SessionState } from '@/app/lib/use-session'
import { NotificationSettingsScreen } from './NotificationSettingsScreen'

jest.mock('@/app/lib/api', () => {
  const actual = jest.requireActual<typeof import('@/app/lib/api')>('@/app/lib/api')

  return { ...actual, apiRequest: jest.fn() }
})

const mockReplace = jest.fn()

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: mockReplace }),
}))

function user(id: string, email: string): Me {
  return {
    id,
    email,
    emailVerified: true,
    displayName: 'Олена',
    handle: id,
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
  }
}

const OLENA: SessionState = {
  status: 'authenticated',
  user: user('user-olena', 'olena@example.com'),
}
const TARAS: SessionState = {
  status: 'authenticated',
  user: user('user-taras', 'taras@example.com'),
}

let mockSession: SessionState = OLENA

jest.mock('@/app/lib/use-session', () => ({ useSession: () => ({ state: mockSession }) }))

const { apiRequest } = jest.requireMock<{ apiRequest: jest.Mock }>('@/app/lib/api')

const SETTINGS_PATH = '/notifications/settings'
const PREFERENCES_PATH = '/me/notification-preferences'

const on = { configured: true, connected: true, available: true }

function preferencesOf(
  address: string,
  channels: Partial<NotificationChannels> = {},
): NotificationPreferencesResponse {
  return {
    preferences: [],
    channels: {
      inApp: on,
      email: { ...on, address, verified: true },
      telegram: { configured: true, connected: false, available: false },
      ...channels,
    },
  }
}

/** Every request the page sends, by `METHOD path`; anything unanswered fails the test. */
let answers: Record<string, () => unknown>
let calls: string[]

function serve(table: Record<string, () => unknown>): void {
  answers = table
  calls = []
  apiRequest.mockImplementation(async (path: string, options?: { method?: string }) => {
    const request = `${options?.method ?? 'GET'} ${path}`
    const answer = answers[request]

    calls.push(request)
    if (answer === undefined) throw new Error(`Немає фейкової відповіді для ${request}`)

    return answer()
  })
}

beforeEach(() => {
  mockSession = OLENA
  mockReplace.mockClear()
  apiRequest.mockReset()
  window.history.pushState({}, '', SETTINGS_PATH)
})

async function renderLoaded() {
  const view = render(<NotificationSettingsScreen />)

  await screen.findByRole('heading', { level: 2, name: 'Канали' })

  return view
}

function channelsCard() {
  return screen.getByRole('region', { name: 'Канали' })
}

describe('доступ', () => {
  it('гостя відправляє на вхід із поверненням сюди й нічого не читає', async () => {
    mockSession = { status: 'guest' }
    serve({})

    render(<NotificationSettingsScreen />)

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith(
        `/login?returnTo=${encodeURIComponent(SETTINGS_PATH)}`,
      )
    })
    expect(screen.getByText('Потрібен вхід. Переадресовую…')).toBeInTheDocument()
    expect(apiRequest).not.toHaveBeenCalled()
  })

  it('інший акаунт у тій самій вкладці — інша сторінка: незбережені позначки попереднього не переживають зміну', async () => {
    const user = userEvent.setup()

    serve({ [`GET ${PREFERENCES_PATH}`]: () => preferencesOf('olena@example.com') })

    const view = await renderLoaded()
    const olenaCell = screen.getByLabelText('Книжку передано — Пошта')

    expect(olenaCell).not.toBeChecked()
    await user.click(olenaCell)
    expect(olenaCell).toBeChecked()

    mockSession = TARAS
    serve({ [`GET ${PREFERENCES_PATH}`]: () => preferencesOf('taras@example.com') })
    view.rerender(<NotificationSettingsScreen />)

    const tarasCard = await screen.findByRole('region', { name: 'Канали' })

    expect(within(tarasCard).getByText('taras@example.com')).toBeInTheDocument()
    expect(screen.getByLabelText('Книжку передано — Пошта')).not.toBeChecked()
    expect(calls).toEqual([`GET ${PREFERENCES_PATH}`])
  })
})

describe('каркас', () => {
  it('веде назад до сповіщень і називає сторінку', async () => {
    serve({ [`GET ${PREFERENCES_PATH}`]: () => preferencesOf('olena@example.com') })

    await renderLoaded()

    const trail = screen.getByRole('navigation', { name: 'Навігація' })

    expect(within(trail).getByRole('link', { name: 'Сповіщення' })).toHaveAttribute(
      'href',
      '/notifications',
    )
    expect(within(trail).getByText('Налаштування')).toHaveAttribute('aria-current', 'page')
    expect(
      screen.getByRole('heading', { level: 1, name: 'Налаштування сповіщень' }),
    ).toBeInTheDocument()
  })
})

describe('канали', () => {
  it('пошта: справжня адреса й підтвердження', async () => {
    serve({ [`GET ${PREFERENCES_PATH}`]: () => preferencesOf('olena@example.com') })

    await renderLoaded()

    const card = channelsCard()

    expect(within(card).getByText('olena@example.com')).toBeInTheDocument()
    expect(within(card).getByText('Підтверджено')).toBeInTheDocument()
    expect(within(card).queryByText(/листи не надсилаємо/)).not.toBeInTheDocument()
  })

  it('непідтверджена пошта: листи не йдуть, але поштові клітинки лишаються керованими', async () => {
    const unverified = {
      configured: true,
      connected: false,
      available: false,
      address: 'olena@example.com',
      verified: false,
    }

    serve({
      [`GET ${PREFERENCES_PATH}`]: () => preferencesOf('olena@example.com', { email: unverified }),
    })

    await renderLoaded()

    const card = channelsCard()

    expect(within(card).getByText('olena@example.com')).toBeInTheDocument()
    expect(within(card).getByText('Не підтверджено')).toBeInTheDocument()
    expect(
      within(card).getByText(/Пошту не підтверджено — листи не надсилаємо/),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('У вас просять книжку — Пошта')).toBeEnabled()
    expect(screen.getByLabelText('Книжку передано — Пошта')).toBeEnabled()
  })

  it('неналаштований бот: підключити неможливо, кнопки немає', async () => {
    serve({
      [`GET ${PREFERENCES_PATH}`]: () =>
        preferencesOf('olena@example.com', {
          telegram: { configured: false, connected: false, available: false },
        }),
    })

    await renderLoaded()

    const card = channelsCard()

    expect(within(card).getByText('Недоступно')).toBeInTheDocument()
    expect(within(card).getByText(/підключити його зараз неможливо/)).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: 'Підключити' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('У вас просять книжку — Telegram')).toBeDisabled()
  })

  it('не підключений Telegram пропонує підключення', async () => {
    serve({ [`GET ${PREFERENCES_PATH}`]: () => preferencesOf('olena@example.com') })

    await renderLoaded()

    expect(within(channelsCard()).getByRole('button', { name: 'Підключити' })).toBeEnabled()
    expect(within(channelsCard()).getByText('Миттєві повідомлення в месенджер')).toBeInTheDocument()
  })
})
