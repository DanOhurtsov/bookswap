/** @jest-environment jsdom */

import '@testing-library/jest-dom'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { HistoryEntry, Me, ReadingStatus } from '@bookswap/shared'
import { ApiRequestError } from '@/app/lib/api'
import { withQueryClient } from '@/app/lib/test-query-client'
import { ToastProvider } from '@/components/ui/toast'
import { namedEntry, ownBookFixture } from '../own-book.test-helpers'
import { OwnBookScreen } from './OwnBookScreen'

/**
 * The own-book page's «Мій статус читання»: the same card as on `/works/:id` (three radios in a
 * group), not a select. The REAL reading-status feature; only `apiRequest` is replaced, by a tiny
 * server that keeps the work's status between a PUT and the next GET.
 */

jest.mock('@/app/lib/api', () => {
  const actual = jest.requireActual<typeof import('@/app/lib/api')>('@/app/lib/api')

  return { ...actual, apiRequest: jest.fn() }
})

const mockReplace = jest.fn()

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn() }),
}))

jest.mock('@/app/lib/use-session', () => ({ useSession: jest.fn() }))

const { apiRequest } = jest.requireMock<{ apiRequest: jest.Mock }>('@/app/lib/api')
const { useSession } = jest.requireMock<{ useSession: jest.Mock }>('@/app/lib/use-session')

const STATUS_PATH = '/me/reading-statuses/work-1'
const HEADING = 'Мій статус читання'

interface RequestOptions {
  method?: string
  body?: { status: ReadingStatus }
}

/** `null` — no row at all. */
let stored: ReadingStatus | null
let entries: HistoryEntry[]

function serve(): void {
  apiRequest.mockImplementation((path: string, options: RequestOptions = {}) => {
    if (path === '/me/library/copies/copy-1') return Promise.resolve(ownBookFixture())
    if (path === '/copies/copy-1/history')
      return Promise.resolve({ copy: { id: 'copy-1' }, entries })

    if (path === STATUS_PATH) {
      if (options.method === 'PUT' && options.body !== undefined) {
        stored = options.body.status

        return Promise.resolve({ workId: 'work-1', status: stored })
      }

      return Promise.resolve({
        workId: 'work-1',
        status: stored ?? 'NOT_READ',
        isSet: stored !== null,
        wasBorrowed: false,
      })
    }

    return Promise.reject(new Error(`unexpected ${path}`))
  })
}

function statusRequests(method = 'GET'): unknown[] {
  return apiRequest.mock.calls.filter(
    ([path, options]) =>
      path === STATUS_PATH && ((options as RequestOptions | undefined)?.method ?? 'GET') === method,
  )
}

function renderScreen() {
  return render(
    withQueryClient(
      <ToastProvider>
        <OwnBookScreen entryId="copy-1" />
      </ToastProvider>,
    ),
  )
}

function group(): HTMLElement {
  return screen.getByRole('radiogroup', { name: HEADING })
}

function radio(name: string): HTMLElement {
  return within(group()).getByRole('radio', { name })
}

beforeEach(() => {
  jest.clearAllMocks()
  apiRequest.mockReset()
  stored = null
  entries = [namedEntry()]
  serve()
  useSession.mockReturnValue({
    state: { status: 'authenticated', user: { id: 'owner-1' } as Me },
    reload: jest.fn(),
  })
})

describe('OwnBookScreen: «Мій статус читання» is the shared card', () => {
  it('is a radiogroup named by its heading, three radios and no select; nothing chosen yet', async () => {
    renderScreen()

    const found = await screen.findByRole('radiogroup', { name: HEADING })
    const heading = screen.getByRole('heading', { level: 2, name: HEADING })

    expect(found).toHaveAttribute('aria-labelledby', heading.id)
    expect(
      within(found)
        .getAllByRole('radio')
        .map((option) => option.closest('label')?.textContent),
    ).toEqual(['Не прочитано', 'Читаю', 'Прочитано'])
    expect(within(found).queryByRole('radio', { checked: true })).toBeNull()
    expect(screen.queryByRole('combobox', { name: HEADING })).not.toBeInTheDocument()
    expect(screen.getByText('Статус бачите лише ви.')).toBeInTheDocument()
  })

  it('shows the work’s saved status as the checked radio', async () => {
    stored = 'READING'
    renderScreen()

    await waitFor(() => {
      expect(radio('Читаю')).toBeChecked()
    })
    expect(radio('Прочитано')).not.toBeChecked()
  })

  it('a choice is saved for the work and shown as saved', async () => {
    const user = userEvent.setup()

    renderScreen()
    await screen.findByRole('radiogroup', { name: HEADING })
    await user.click(radio('Прочитано'))

    expect(await screen.findByText('Збережено: «Прочитано».')).toBeInTheDocument()
    expect(radio('Прочитано')).toBeChecked()
    expect(apiRequest).toHaveBeenCalledWith(STATUS_PATH, {
      method: 'PUT',
      body: { status: 'READ' },
      schema: expect.anything() as unknown,
    })
    expect(stored).toBe('READ')
  })

  it('a failed save keeps the confirmed status; the retry saves the attempted one', async () => {
    const user = userEvent.setup()

    stored = 'READING'
    renderScreen()
    await waitFor(() => {
      expect(radio('Читаю')).toBeChecked()
    })

    apiRequest.mockRejectedValueOnce(
      new ApiRequestError(503, { code: 'INTERNAL_ERROR', message: 'Сервер недоступний' }),
    )
    await user.click(radio('Прочитано'))

    expect(await screen.findByRole('alert')).toHaveTextContent('Сервер недоступний')
    expect(radio('Читаю')).toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Спробувати ще раз' }))

    expect(await screen.findByText('Збережено: «Прочитано».')).toBeInTheDocument()
    expect(radio('Прочитано')).toBeChecked()
    expect(screen.queryByRole('button', { name: 'Спробувати ще раз' })).not.toBeInTheDocument()
    expect(statusRequests('PUT')).toHaveLength(2)
  })

  it('a guest is sent to log in: no card and no status request', async () => {
    useSession.mockReturnValue({ state: { status: 'guest' }, reload: jest.fn() })
    renderScreen()

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalled()
    })
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
    expect(statusRequests()).toEqual([])
  })
})
