/** @jest-environment jsdom */

import '@testing-library/jest-dom'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  NOTIFICATION_TYPE,
  type Me,
  type NotificationChannels,
  type NotificationPreferencesResponse,
} from '@bookswap/shared'
import { ApiRequestError } from '@/app/lib/api'
import type { SessionState } from '@/app/lib/use-session'
import { ToastProvider } from '@/components/ui/toast'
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

/** A request that answers when the test says so: what the page shows while it is on its way. */
function deferred<T>() {
  let resolve: (value: T) => void = () => undefined
  let reject: (error: unknown) => void = () => undefined
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve
    reject = onReject
  })

  return { promise, resolve, reject }
}

const LINK = 'https://t.me/bookswap_bot?start=one-time-token'

/** The answer to «Підключити»: a link that works for ten minutes from the moment it is asked for. */
function freshLink() {
  return { deepLink: LINK, expiresAt: new Date(Date.now() + 10 * 60_000).toISOString() }
}

const serverDown = () =>
  new ApiRequestError(500, { code: 'INTERNAL_ERROR', message: 'Сервер недоступний' })

beforeAll(() => {
  // jsdom has no modal dialogs: `showModal()` and `close()` only toggle `open`.
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false
  }
})

beforeEach(() => {
  mockSession = OLENA
  mockReplace.mockClear()
  apiRequest.mockReset()
  window.history.pushState({}, '', SETTINGS_PATH)
})

async function renderLoaded() {
  // The success toast is the app's (`ToastProvider` in the root layout).
  const view = render(<NotificationSettingsScreen />, { wrapper: ToastProvider })

  await screen.findByRole('heading', { level: 2, name: 'Канали' })

  return view
}

function channelsCard() {
  return screen.getByRole('region', { name: 'Канали' })
}

function eventsCard() {
  return screen.getByRole('region', { name: 'Про що повідомляти' })
}

/** Answers a held request, then lets everything it was holding back run to the end. */
async function release(request: ReturnType<typeof deferred<undefined>>) {
  await act(async () => {
    request.resolve(undefined)
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

async function unlinkTelegram(user: ReturnType<typeof userEvent.setup>) {
  await user.click(within(channelsCard()).getByRole('button', { name: 'Відключити' }))
  await user.click(
    within(screen.getByRole('alertdialog', { name: 'Відключити Telegram?' })).getByRole('button', {
      name: 'Відключити',
    }),
  )
}

describe('доступ', () => {
  it('гостя відправляє на вхід із поверненням сюди й нічого не читає', async () => {
    mockSession = { status: 'guest' }
    serve({})

    render(<NotificationSettingsScreen />, { wrapper: ToastProvider })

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

describe('збереження', () => {
  it('невдале: банер під матрицею, вибір лишається, повтор надсилає ті самі зміни', async () => {
    const user = userEvent.setup()
    const saved: unknown[] = []

    serve({
      [`GET ${PREFERENCES_PATH}`]: () => preferencesOf('olena@example.com'),
      [`PUT ${PREFERENCES_PATH}`]: (options) => {
        saved.push(options?.body)
        if (saved.length === 1) throw serverDown()
      },
    })

    await renderLoaded()

    const cell = screen.getByLabelText('Книжку передано — Пошта')

    await user.click(cell)
    await user.click(screen.getByRole('button', { name: 'Зберегти' }))

    const banner = await within(eventsCard()).findByRole('alert')

    expect(banner).toHaveTextContent('Не вдалося зберегти зміни')
    expect(banner).toHaveTextContent('Сервер недоступний')
    expect(within(channelsCard()).queryByRole('alert')).not.toBeInTheDocument()
    expect(cell).toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Спробувати ще раз' }))

    expect(await screen.findByText('Налаштування збережено.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(saved).toEqual([
      { preferences: [{ type: 'LOAN_HANDED_OVER', channel: 'EMAIL', enabled: true }] },
      { preferences: [{ type: 'LOAN_HANDED_OVER', channel: 'EMAIL', enabled: true }] },
    ])
  })

  it('«Скасувати зміни» після невдалого збереження прибирає і зміни, і банер', async () => {
    const user = userEvent.setup()

    serve({
      [`GET ${PREFERENCES_PATH}`]: () => preferencesOf('olena@example.com'),
      [`PUT ${PREFERENCES_PATH}`]: () => {
        throw serverDown()
      },
    })

    await renderLoaded()

    const cell = screen.getByLabelText('Книжку передано — Пошта')

    await user.click(cell)
    await user.click(screen.getByRole('button', { name: 'Зберегти' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Не вдалося зберегти зміни')

    await user.click(screen.getByRole('button', { name: 'Скасувати зміни' }))

    expect(cell).not.toBeChecked()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Зберегти' })).toBeDisabled()
  })

  it('PUT, що відповів уже після зміни акаунта, тосту не показує; у новому акаунті тост — як завжди', async () => {
    const user = userEvent.setup()
    const late = deferred<undefined>()
    let puts = 0

    serve({
      [`GET ${PREFERENCES_PATH}`]: () =>
        preferencesOf(mockSession === TARAS ? 'taras@example.com' : 'olena@example.com'),
      [`PUT ${PREFERENCES_PATH}`]: () => {
        puts += 1

        return puts === 1 ? late.promise : undefined
      },
    })

    const view = await renderLoaded()

    await user.click(screen.getByLabelText('Книжку передано — Пошта'))
    await user.click(screen.getByRole('button', { name: 'Зберегти' }))
    expect(screen.getByRole('button', { name: 'Зберігаю…' })).toBeDisabled()

    mockSession = TARAS
    view.rerender(<NotificationSettingsScreen />)
    expect(
      within(await screen.findByRole('region', { name: 'Канали' })).getByText('taras@example.com'),
    ).toBeInTheDocument()

    await release(late)

    expect(screen.queryByText('Налаштування збережено.')).not.toBeInTheDocument()

    await user.click(screen.getByLabelText('Книжку передано — Пошта'))
    await user.click(screen.getByRole('button', { name: 'Зберегти' }))

    expect(await screen.findByText('Налаштування збережено.')).toBeInTheDocument()
    expect(calls).toEqual([
      `GET ${PREFERENCES_PATH}`,
      `PUT ${PREFERENCES_PATH}`,
      `GET ${PREFERENCES_PATH}`,
      `PUT ${PREFERENCES_PATH}`,
      `GET ${PREFERENCES_PATH}`,
    ])
  })
})

describe('Telegram', () => {
  it('«Підключити»: одноразове посилання з відліком; протухле зникає, новий запит дає новий відлік', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-09T12:00:00.000Z') })
    try {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime })

      serve({
        [`GET ${PREFERENCES_PATH}`]: () => preferencesOf('olena@example.com'),
        'POST /me/telegram/link': freshLink,
      })

      await renderLoaded()
      await user.click(within(channelsCard()).getByRole('button', { name: 'Підключити' }))

      const open = await within(channelsCard()).findByRole('link', { name: 'Відкрити Telegram' })

      expect(open).toHaveAttribute('href', LINK)
      expect(open).toHaveAttribute('target', '_blank')
      expect(within(channelsCard()).getByText('Чекаємо на підтвердження…')).toBeInTheDocument()
      expect(within(channelsCard()).getByText(/спрацює один раз/)).toHaveTextContent(
        'діє ще 10:00.',
      )

      act(() => {
        jest.advanceTimersByTime(1000)
      })
      expect(within(channelsCard()).getByText(/спрацює один раз/)).toHaveTextContent('діє ще 9:59.')

      act(() => {
        jest.advanceTimersByTime(9 * 60_000 + 59_000)
      })
      expect(within(channelsCard()).getByRole('status')).toHaveTextContent(
        'Посилання протухло. Натисніть «Підключити» ще раз.',
      )
      expect(
        within(channelsCard()).queryByRole('link', { name: 'Відкрити Telegram' }),
      ).not.toBeInTheDocument()
      expect(
        within(channelsCard()).getByText('Миттєві повідомлення в месенджер'),
      ).toBeInTheDocument()

      await user.click(within(channelsCard()).getByRole('button', { name: 'Підключити' }))

      expect(
        await within(channelsCard()).findByRole('link', { name: 'Відкрити Telegram' }),
      ).toBeInTheDocument()
      expect(within(channelsCard()).getByText(/спрацює один раз/)).toHaveTextContent(
        'діє ще 10:00.',
      )
      expect(calls).toEqual([
        `GET ${PREFERENCES_PATH}`,
        'POST /me/telegram/link',
        'POST /me/telegram/link',
      ])
    } finally {
      jest.useRealTimers()
    }
  })

  it('перевірка після Start: поки вона йде і коли впала, форма й посилання лишаються', async () => {
    const user = userEvent.setup()
    const check = deferred<NotificationPreferencesResponse>()
    let reads = 0

    serve({
      [`GET ${PREFERENCES_PATH}`]: () => {
        reads += 1

        return reads === 1 ? preferencesOf('olena@example.com') : check.promise
      },
      'POST /me/telegram/link': freshLink,
    })

    await renderLoaded()

    const cell = screen.getByLabelText('Книжку передано — Пошта')

    await user.click(cell)
    await user.click(within(channelsCard()).getByRole('button', { name: 'Підключити' }))
    await within(channelsCard()).findByRole('link', { name: 'Відкрити Telegram' })
    await user.click(screen.getByRole('button', { name: 'Я натиснув Start — перевірити' }))

    expect(await screen.findByText('Оновлюю…')).toBeInTheDocument()
    expect(
      within(channelsCard()).getByRole('link', { name: 'Відкрити Telegram' }),
    ).toBeInTheDocument()
    expect(cell).toBeChecked()

    await act(async () => {
      check.reject(serverDown())
      await check.promise.catch(() => undefined)
    })

    expect(await screen.findByRole('alert')).toHaveTextContent('Не вдалося оновити')
    expect(screen.queryByText('Оновлюю…')).not.toBeInTheDocument()
    expect(
      within(channelsCard()).getByRole('link', { name: 'Відкрити Telegram' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Книжку передано — Пошта')).toBeChecked()
  })

  it('перевірка після Start знайшла зв’язок: посилання зникає, Telegram підключено', async () => {
    const user = userEvent.setup()
    let reads = 0

    serve({
      [`GET ${PREFERENCES_PATH}`]: () => {
        reads += 1

        return reads === 1
          ? preferencesOf('olena@example.com')
          : preferencesOf('olena@example.com', { telegram: on })
      },
      'POST /me/telegram/link': freshLink,
    })

    await renderLoaded()
    await user.click(within(channelsCard()).getByRole('button', { name: 'Підключити' }))
    await within(channelsCard()).findByRole('link', { name: 'Відкрити Telegram' })
    await user.click(screen.getByRole('button', { name: 'Я натиснув Start — перевірити' }))

    expect(await within(channelsCard()).findByText('Підключено')).toBeInTheDocument()
    expect(within(channelsCard()).getByRole('button', { name: 'Відключити' })).toBeEnabled()
    expect(
      within(channelsCard()).queryByRole('link', { name: 'Відкрити Telegram' }),
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText('У вас просять книжку — Telegram')).toBeEnabled()
  })

  it('«Відключити» — лише після підтвердження; тоді DELETE, перечитування й тост', async () => {
    const user = userEvent.setup()
    let linked = true

    serve({
      [`GET ${PREFERENCES_PATH}`]: () =>
        preferencesOf('olena@example.com', linked ? { telegram: on } : {}),
      'DELETE /me/telegram': () => {
        linked = false
      },
    })

    await renderLoaded()
    await user.click(within(channelsCard()).getByRole('button', { name: 'Відключити' }))

    const dialog = screen.getByRole('alertdialog', { name: 'Відключити Telegram?' })

    await user.click(within(dialog).getByRole('button', { name: 'Скасувати' }))
    expect(calls).toEqual([`GET ${PREFERENCES_PATH}`])

    await user.click(within(channelsCard()).getByRole('button', { name: 'Відключити' }))
    await user.click(within(dialog).getByRole('button', { name: 'Відключити' }))

    expect(await screen.findByText('Telegram відключено.')).toBeInTheDocument()
    expect(within(channelsCard()).getByRole('button', { name: 'Підключити' })).toBeEnabled()
    expect(calls).toEqual([
      `GET ${PREFERENCES_PATH}`,
      'DELETE /me/telegram',
      `GET ${PREFERENCES_PATH}`,
    ])
  })

  it('невдале підключення — помилка в рядку Telegram, а не під матрицею', async () => {
    const user = userEvent.setup()

    serve({
      [`GET ${PREFERENCES_PATH}`]: () => preferencesOf('olena@example.com'),
      'POST /me/telegram/link': () => {
        throw serverDown()
      },
    })

    await renderLoaded()
    await user.click(within(channelsCard()).getByRole('button', { name: 'Підключити' }))

    expect(await within(channelsCard()).findByRole('alert')).toHaveTextContent('Сервер недоступний')
    expect(within(eventsCard()).queryByRole('alert')).not.toBeInTheDocument()
    expect(within(channelsCard()).getByRole('button', { name: 'Підключити' })).toBeEnabled()
  })
})

describe('Telegram: зміна підключення не скидає незбережене', () => {
  it('успішна перевірка після Start: колонка відкривається, посилання зникає назавжди, позначки пошти й застосунку лишаються', async () => {
    const user = userEvent.setup()
    const saved: unknown[] = []
    let linked = false

    serve({
      // Linked, the answer also brings a cell changed elsewhere meanwhile: the person never touched it.
      [`GET ${PREFERENCES_PATH}`]: () =>
        linked
          ? {
              ...preferencesOf('olena@example.com', { telegram: on }),
              preferences: [{ type: 'FRIEND_REQUESTED', channel: 'EMAIL', enabled: false }],
            }
          : preferencesOf('olena@example.com'),
      'POST /me/telegram/link': freshLink,
      [`PUT ${PREFERENCES_PATH}`]: (options) => {
        saved.push(options?.body)
      },
      'DELETE /me/telegram': () => {
        linked = false
      },
    })

    await renderLoaded()
    await user.click(screen.getByLabelText('Книжку передано — Пошта'))
    await user.click(screen.getByLabelText('Термін минув — У застосунку'))
    await user.click(within(channelsCard()).getByRole('button', { name: 'Підключити' }))
    await within(channelsCard()).findByRole('link', { name: 'Відкрити Telegram' })

    linked = true // The person pressed Start in the bot.
    await user.click(screen.getByRole('button', { name: 'Я натиснув Start — перевірити' }))

    expect(await within(channelsCard()).findByText('Підключено')).toBeInTheDocument()
    expect(
      within(channelsCard()).queryByRole('link', { name: 'Відкрити Telegram' }),
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText('Книжку передано — Пошта')).toBeChecked()
    expect(screen.getByLabelText('Термін минув — У застосунку')).not.toBeChecked()
    expect(screen.getByLabelText('Новий запит у друзі — Пошта')).not.toBeChecked()
    expect(screen.getByLabelText('У вас просять книжку — Telegram')).toBeEnabled()
    expect(screen.getByLabelText('У вас просять книжку — Telegram')).toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Зберегти' }))

    expect(await screen.findByText('Налаштування збережено.')).toBeInTheDocument()
    expect(saved).toEqual([
      {
        preferences: [
          { type: 'LOAN_HANDED_OVER', channel: 'EMAIL', enabled: true },
          { type: 'LOAN_OVERDUE', channel: 'IN_APP', enabled: false },
        ],
      },
    ])

    // The link was spent on this link: unlinked again, it must not come back while it still ticks.
    await unlinkTelegram(user)

    expect(await screen.findByText('Telegram відключено.')).toBeInTheDocument()
    expect(within(channelsCard()).getByRole('button', { name: 'Підключити' })).toBeEnabled()
    expect(
      within(channelsCard()).queryByRole('link', { name: 'Відкрити Telegram' }),
    ).not.toBeInTheDocument()
    expect(within(channelsCard()).queryByText(/спрацює один раз/)).not.toBeInTheDocument()
  })

  it('відключення: позначки Telegram ідуть разом із колонкою, позначка пошти лишається', async () => {
    const user = userEvent.setup()
    const saved: unknown[] = []
    let linked = true

    serve({
      [`GET ${PREFERENCES_PATH}`]: () =>
        preferencesOf('olena@example.com', linked ? { telegram: on } : {}),
      'DELETE /me/telegram': () => {
        linked = false
      },
      [`PUT ${PREFERENCES_PATH}`]: (options) => {
        saved.push(options?.body)
      },
    })

    await renderLoaded()
    await user.click(screen.getByLabelText('Книжку передано — Пошта'))
    await user.click(screen.getByLabelText('У вас просять книжку — Telegram'))
    await unlinkTelegram(user)

    expect(await screen.findByText('Telegram відключено.')).toBeInTheDocument()
    expect(screen.getByLabelText('Книжку передано — Пошта')).toBeChecked()
    expect(screen.getByLabelText('У вас просять книжку — Telegram')).toBeDisabled()
    expect(screen.getByLabelText('У вас просять книжку — Telegram')).not.toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Зберегти' }))

    expect(await screen.findByText('Налаштування збережено.')).toBeInTheDocument()
    expect(saved).toEqual([
      { preferences: [{ type: 'LOAN_HANDED_OVER', channel: 'EMAIL', enabled: true }] },
    ])
  })

  it('відключення, що відповіло вже після виходу, тосту не показує', async () => {
    const user = userEvent.setup()
    const late = deferred<undefined>()

    serve({
      [`GET ${PREFERENCES_PATH}`]: () => preferencesOf('olena@example.com', { telegram: on }),
      'DELETE /me/telegram': () => late.promise,
    })

    const view = await renderLoaded()

    await unlinkTelegram(user)

    mockSession = { status: 'guest' }
    view.rerender(<NotificationSettingsScreen />)
    expect(await screen.findByText('Потрібен вхід. Переадресовую…')).toBeInTheDocument()

    await release(late)

    expect(screen.queryByText('Telegram відключено.')).not.toBeInTheDocument()
    expect(calls).toEqual([`GET ${PREFERENCES_PATH}`, 'DELETE /me/telegram'])
  })
})
