/** @jest-environment jsdom */

import '@testing-library/jest-dom'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Notification } from '@bookswap/shared'
import { withQueryClient } from '@/app/lib/test-query-client'
import type { SessionState } from '@/app/lib/use-session'
import { NavBarNotifications } from '@/components/NavBar/NavBarNotifications'
import {
  MARTA,
  NETWORK_ERROR,
  createFakeServer,
  friendRequested,
  pendingRequest,
  type FakeServer,
} from '@/features/friend-requests/friend-requests.test-helpers'
import NotificationsPage from './page'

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
  id: 'n-loan',
  type: 'LOAN_REQUESTED',
  payload: { loanId: 'loan-1', copyId: 'copy-1', actorId: 'user-2' },
  readAt: null,
  createdAt: '2026-10-02T10:00:00.000Z',
}

const LOAN_APPROVED_READ: Notification = {
  id: 'n-approved',
  type: 'LOAN_APPROVED',
  payload: { loanId: 'loan-2', copyId: 'copy-2', actorId: 'user-2' },
  readAt: '2026-10-01T12:00:00.000Z',
  createdAt: '2026-10-01T11:00:00.000Z',
}

let server: FakeServer

function serve(): void {
  server = createFakeServer({
    notifications: [LOAN_REQUESTED, friendRequested('n-marta', martaRequest), LOAN_APPROVED_READ],
    incoming: [martaRequest],
  })
  apiRequest.mockImplementation(server.handle)
}

/** The navbar is mounted on every page, so `/notifications` always has two readers. */
function renderScreen() {
  return render(
    withQueryClient(
      <>
        <NavBarNotifications />
        <NotificationsPage />
      </>,
    ),
  )
}

const readAllCalls = () => server.count('POST /me/notifications/read-all')

function rowOf(label: string, scope: HTMLElement = document.body): HTMLElement {
  const row = within(scope).getByText(label).closest('li')

  if (row === null) throw new Error(`Немає рядка «${label}»`)

  return row
}

beforeEach(() => {
  apiRequest.mockReset()
  serve()
})

describe('NotificationsPage: усі / непрочитані й «Прочитати всі» (BS-127)', () => {
  it('«Непрочитані» показує лише сповіщення без readAt, «Усі» — усю історію', async () => {
    const user = userEvent.setup()

    renderScreen()

    expect(await screen.findByText('Ваше прохання погодили')).toBeVisible()

    await user.click(screen.getByRole('switch', { name: 'Лише непрочитані' }))

    expect(await screen.findByText('У вас просять книжку')).toBeVisible()
    expect(screen.getByText('Новий запит у друзі')).toBeVisible()
    expect(screen.queryByText('Ваше прохання погодили')).not.toBeInTheDocument()

    await user.click(screen.getByRole('switch', { name: 'Лише непрочитані' }))

    expect(await screen.findByText('Ваше прохання погодили')).toBeVisible()
  })

  it('позначає все прочитаним без видалення історії; лічильник на дзвіночку оновлюється, кнопка гасне', async () => {
    const user = userEvent.setup()

    renderScreen()

    expect(
      await screen.findByRole('button', { name: 'Відкрити сповіщення: 2 непрочитаних' }),
    ).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Позначити все прочитаним' }))

    expect(await screen.findByRole('button', { name: 'Відкрити сповіщення' })).toBeVisible()
    await waitFor(() => expect(rowOf('У вас просять книжку')).not.toHaveTextContent('Непрочитане'))
    expect(rowOf('Ваше прохання погодили')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Позначити все прочитаним' })).toBeDisabled()
    expect(screen.getByRole('switch', { name: 'Лише непрочитані' })).toBeVisible()
    expect(server.state.notifications).toHaveLength(3)
    expect(readAllCalls()).toBe(1)

    await user.click(screen.getByRole('switch', { name: 'Лише непрочитані' }))

    expect(await screen.findByRole('heading', { name: 'Усе прочитано' })).toBeVisible()
  })

  it('прочитаний запит у друзі не прийнято й не відхилено: в «Усіх» на нього досі можна відповісти', async () => {
    const user = userEvent.setup()

    renderScreen()
    await user.click(await screen.findByRole('button', { name: 'Позначити все прочитаним' }))
    await waitFor(() => expect(rowOf('Новий запит у друзі')).not.toHaveTextContent('Непрочитане'))

    expect(server.state.incoming).toEqual([martaRequest])
    expect(server.count(`PATCH /friends/requests/${martaRequest.id}`)).toBe(0)

    const group = screen.getByRole('group', { name: `Запит у друзі від ${MARTA.displayName}` })

    await user.click(within(group).getByRole('button', { name: 'Прийняти' }))

    expect(await screen.findByText(/^Запит прийнято/)).toBeVisible()
    expect(server.count('PATCH /me/notifications/n-marta/read')).toBe(0)
  })

  it('«Позначити прочитаним» на одному рядку теж оновлює лічильник на дзвіночку', async () => {
    const user = userEvent.setup()

    renderScreen()
    await screen.findByText('Новий запит у друзі')

    await user.click(
      within(rowOf('Новий запит у друзі')).getByRole('button', { name: 'Позначити прочитаним' }),
    )

    expect(
      await screen.findByRole('button', { name: 'Відкрити сповіщення: 1 непрочитаних' }),
    ).toBeVisible()
  })

  it('під час запиту кнопка заблокована, і подвійний клік не надсилає другого запиту', async () => {
    const user = userEvent.setup()
    const release = server.holdNext('read-all')

    renderScreen()
    await user.dblClick(await screen.findByRole('button', { name: 'Позначити все прочитаним' }))

    expect(screen.getByRole('button', { name: 'Позначаю…' })).toBeDisabled()

    release()

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Позначити все прочитаним' })).toBeDisabled(),
    )
    expect(readAllCalls()).toBe(1)
  })

  it('помилка показується, нічого не позначено, повторне натискання спрацьовує', async () => {
    const user = userEvent.setup()

    server.failNext('read-all', NETWORK_ERROR)
    renderScreen()
    await user.click(await screen.findByRole('button', { name: 'Позначити все прочитаним' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/^Не вдалося звʼязатися з API/)
    expect(server.state.notifications.filter((item) => item.readAt === null)).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: 'Позначити все прочитаним' }))

    expect(await screen.findByRole('button', { name: 'Відкрити сповіщення' })).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(readAllCalls()).toBe(2)
  })
})

describe('NavBarNotifications: «Прочитати всі» з панелі (BS-127)', () => {
  async function openPanel(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
    await user.click(await screen.findByRole('button', { name: /^Відкрити сповіщення/ }))

    return screen.findByRole('dialog', { name: 'Сповіщення' })
  }

  it('панель без фільтрів показує прочитані й непрочитані разом; фільтри лишаються на сторінці', async () => {
    const user = userEvent.setup()

    renderScreen()

    const panel = await openPanel(user)

    expect(await within(panel).findByText('Ваше прохання погодили')).toBeVisible()
    expect(within(panel).getByText('У вас просять книжку')).toBeVisible()
    expect(
      within(panel).queryByRole('switch', { name: 'Лише непрочитані' }),
    ).not.toBeInTheDocument()
    expect(
      screen
        .getByRole('switch', { name: 'Лише непрочитані', hidden: true })
        .closest('[role=dialog]'),
    ).toBeNull()
  })

  it('«Прочитати всі» на сторінці оновлює відкриту панель: акцент гасне, рядки лишаються', async () => {
    const user = userEvent.setup()

    renderScreen()

    const panel = await openPanel(user)

    await within(panel).findByText('У вас просять книжку')
    expect(rowOf('У вас просять книжку', panel)).toHaveClass('border-l-(--bookswap-accent)')

    // The page sits behind the modal panel; the page's own button is the action under test.
    const pageReadAll = screen
      .getAllByRole('button', { name: 'Позначити все прочитаним', hidden: true })
      .find((button) => button.closest('[role=dialog]') === null)

    if (pageReadAll === undefined) throw new Error('Немає кнопки сторінки')
    fireEvent.click(pageReadAll)

    await waitFor(() =>
      expect(rowOf('У вас просять книжку', panel)).not.toHaveClass('border-l-(--bookswap-accent)'),
    )
    expect(rowOf('У вас просять книжку', panel)).not.toHaveTextContent('нове')
    expect(rowOf('Ваше прохання погодили', panel)).toBeVisible()
    expect(within(panel).getByRole('button', { name: 'Прочитати всі' })).toBeDisabled()
    expect(readAllCalls()).toBe(1)
  })

  it('після успіху оновлюється і панель, і відкрита сторінка сповіщень', async () => {
    const user = userEvent.setup()

    renderScreen()

    const panel = await openPanel(user)

    await user.click(within(panel).getByRole('button', { name: 'Прочитати всі' }))

    await waitFor(() =>
      expect(within(panel).getByRole('button', { name: 'Прочитати всі' })).toBeDisabled(),
    )
    expect(rowOf('Ваше прохання погодили', panel)).toBeVisible()

    await user.keyboard('{Escape}')

    await waitFor(() => expect(rowOf('У вас просять книжку')).not.toHaveTextContent('Непрочитане'))
    expect(screen.getByRole('button', { name: 'Позначити все прочитаним' })).toBeDisabled()
  })

  it('помилка показується в панелі, кнопка лишається для повтору', async () => {
    const user = userEvent.setup()

    server.failNext('read-all', NETWORK_ERROR)
    renderScreen()

    const panel = await openPanel(user)

    await user.click(within(panel).getByRole('button', { name: 'Прочитати всі' }))

    expect(await within(panel).findByRole('alert')).toHaveTextContent(
      /^Не вдалося звʼязатися з API/,
    )

    await user.click(within(panel).getByRole('button', { name: 'Прочитати всі' }))

    await waitFor(() =>
      expect(within(panel).getByRole('button', { name: 'Прочитати всі' })).toBeDisabled(),
    )
    expect(within(panel).queryByRole('alert')).not.toBeInTheDocument()
    expect(readAllCalls()).toBe(2)
  })
})
