/** @jest-environment jsdom */

import '@testing-library/jest-dom'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  NOTIFICATION_TYPE,
  type Me,
  type NotificationChannels,
  type NotificationPreferencesResponse,
} from '@bookswap/shared'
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

interface RequestOptions {
  method?: string
  body?: unknown
}

/** Every request the page sends, by `METHOD path`; anything unanswered fails the test. */
let answers: Record<string, (options?: RequestOptions) => unknown>
let calls: string[]

function serve(table: Record<string, (options?: RequestOptions) => unknown>): void {
  answers = table
  calls = []
  apiRequest.mockImplementation(async (path: string, options?: RequestOptions) => {
    const request = `${options?.method ?? 'GET'} ${path}`
    const answer = answers[request]

    calls.push(request)
    if (answer === undefined) throw new Error(`Немає фейкової відповіді для ${request}`)

    return answer(options)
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

describe('матриця «Про що повідомляти»', () => {
  it('кожен тип події — окрема група з трьома прапорцями, що називають подію й канал', async () => {
    serve({ [`GET ${PREFERENCES_PATH}`]: () => preferencesOf('olena@example.com') })

    await renderLoaded()

    const matrix = screen.getByRole('region', { name: 'Про що повідомляти' })
    const groups = within(matrix).getAllByRole('group')

    expect(groups).toHaveLength(NOTIFICATION_TYPE.length)
    for (const group of groups) {
      const event = group.getAttribute('aria-labelledby')
      const title = event === null ? '' : (document.getElementById(event)?.textContent ?? '')

      expect(
        within(group)
          .getAllByRole('checkbox')
          .map((box) => box.getAttribute('aria-label')),
      ).toEqual(['У застосунку', 'Пошта', 'Telegram'].map((channel) => `${title} — ${channel}`))
    }
  })

  it('«Зберегти» надсилає лише змінені клітинки й перечитує налаштування', async () => {
    const user = userEvent.setup()
    const saved: unknown[] = []

    serve({
      [`GET ${PREFERENCES_PATH}`]: () => preferencesOf('olena@example.com'),
      [`PUT ${PREFERENCES_PATH}`]: (options) => {
        saved.push(options?.body)
      },
    })

    await renderLoaded()

    const save = screen.getByRole('button', { name: 'Зберегти' })

    expect(save).toBeDisabled()

    await user.click(screen.getByLabelText('Книжку передано — Пошта'))
    await user.click(screen.getByLabelText('Термін минув — У застосунку'))
    // Twice: back where it was, so not a change.
    await user.click(screen.getByLabelText('Новий запит у друзі — Пошта'))
    await user.click(screen.getByLabelText('Новий запит у друзі — Пошта'))
    await user.click(save)

    expect(await screen.findByText('Налаштування збережено.')).toBeInTheDocument()
    expect(saved).toEqual([
      {
        preferences: [
          { type: 'LOAN_HANDED_OVER', channel: 'EMAIL', enabled: true },
          { type: 'LOAN_OVERDUE', channel: 'IN_APP', enabled: false },
        ],
      },
    ])
    expect(calls).toEqual([
      `GET ${PREFERENCES_PATH}`,
      `PUT ${PREFERENCES_PATH}`,
      `GET ${PREFERENCES_PATH}`,
    ])
  })

  it('«Скасувати зміни» повертає збережений вибір без жодного запиту', async () => {
    const user = userEvent.setup()

    serve({ [`GET ${PREFERENCES_PATH}`]: () => preferencesOf('olena@example.com') })

    await renderLoaded()

    const cell = screen.getByLabelText('Книжку передано — Пошта')

    await user.click(cell)
    expect(cell).toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Скасувати зміни' }))

    expect(cell).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Зберегти' })).toBeDisabled()
    expect(calls).toEqual([`GET ${PREFERENCES_PATH}`])
  })
})
