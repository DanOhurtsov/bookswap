/** @jest-environment jsdom */

import '@testing-library/jest-dom'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReadingStatus } from '@bookswap/shared'
import { ApiRequestError } from '@/app/lib/api'
import { withQueryClient } from '@/app/lib/test-query-client'
import { ReadingStatusCard } from './ReadingStatusCard'

/**
 * RS14 (10j.2), BS-140: the viewer's own status card on the work and own-book pages — three radios in
 * a group (canvas «Work Page upd»). `apiRequest` is replaced by a tiny in-memory server, so
 * "re-reading" means a fresh GET that returns what the last PUT stored.
 */

jest.mock('@/app/lib/api', () => {
  const actual = jest.requireActual<typeof import('@/app/lib/api')>('@/app/lib/api')

  return { ...actual, apiRequest: jest.fn() }
})

jest.mock('@/app/lib/use-session', () => ({ useSession: jest.fn() }))

const { apiRequest } = jest.requireMock<{ apiRequest: jest.Mock }>('@/app/lib/api')
const { useSession } = jest.requireMock<{ useSession: jest.Mock }>('@/app/lib/use-session')

const FIELD = 'Мій статус читання'

function apiError(message: string): ApiRequestError {
  return new ApiRequestError(503, { code: 'INTERNAL_ERROR', message })
}

interface RequestOptions {
  method?: string
  body?: { status: ReadingStatus }
}

/** `null` — no row at all. */
let stored: ReadingStatus | null
let wasBorrowed: boolean

function serve(): void {
  apiRequest.mockImplementation((path: string, options: RequestOptions = {}) => {
    if (path !== '/me/reading-statuses/w-1') return Promise.reject(new Error(`unexpected ${path}`))

    if (options.method === 'PUT' && options.body !== undefined) {
      stored = options.body.status

      return Promise.resolve({ workId: 'w-1', status: stored })
    }

    return Promise.resolve({
      workId: 'w-1',
      status: stored ?? 'NOT_READ',
      isSet: stored !== null,
      wasBorrowed,
    })
  })
}

function group(): HTMLElement {
  return screen.getByRole('radiogroup', { name: FIELD })
}

/** The chosen segment's label, or `null` when none is chosen. */
function chosen(): string | null {
  return (
    within(group()).queryByRole('radio', { checked: true })?.closest('label')?.textContent ?? null
  )
}

async function choose(user: ReturnType<typeof userEvent.setup>, label: string): Promise<void> {
  await user.click(within(group()).getByRole('radio', { name: label }))
}

function puts(): unknown[] {
  return apiRequest.mock.calls.filter(
    ([, options]) => (options as RequestOptions | undefined)?.method === 'PUT',
  )
}

function renderPanel(): ReturnType<typeof render> {
  return render(withQueryClient(<ReadingStatusCard workId="w-1" />))
}

beforeEach(() => {
  jest.clearAllMocks()
  apiRequest.mockReset()
  stored = null
  wasBorrowed = false
  useSession.mockReturnValue({ state: { status: 'authenticated', user: { id: 'me' } } })
  serve()
})

describe('ReadingStatusCard (RS14, BS-140; canvas «Work Page upd»)', () => {
  it('without a row shows loading, then no chosen segment — not «Не прочитано» — and no tag', async () => {
    renderPanel()

    expect(screen.getByText('Завантажую статус…')).toBeInTheDocument()
    expect(await screen.findByRole('radiogroup', { name: FIELD })).toBeInTheDocument()
    expect(chosen()).toBeNull()
    expect(screen.queryByText('Була позичена')).not.toBeInTheDocument()
    expect(screen.getByText('Статус бачите лише ви.')).toBeInTheDocument()
  })

  it('an explicit NOT_READ shows «Не прочитано»', async () => {
    stored = 'NOT_READ'
    renderPanel()

    await screen.findByRole('radiogroup', { name: FIELD })
    expect(chosen()).toBe('Не прочитано')
  })

  it('choosing «Не прочитано» with nothing set sends it (BS-140: it creates the record)', async () => {
    const user = userEvent.setup()

    renderPanel()
    await screen.findByRole('radiogroup', { name: FIELD })
    await choose(user, 'Не прочитано')

    expect(await screen.findByText('Збережено: «Не прочитано».')).toBeInTheDocument()
    expect(chosen()).toBe('Не прочитано')
    expect(apiRequest).toHaveBeenLastCalledWith('/me/reading-statuses/w-1', {
      method: 'PUT',
      body: { status: 'NOT_READ' },
      schema: expect.anything() as unknown,
    })
  })

  it('changes to every status in turn and a fresh mount re-reads the saved value', async () => {
    const user = userEvent.setup()
    const { unmount } = renderPanel()

    await screen.findByRole('radiogroup', { name: FIELD })

    for (const [label, status] of [
      ['Читаю', 'READING'],
      ['Прочитано', 'READ'],
      ['Не прочитано', 'NOT_READ'],
      ['Прочитано', 'READ'],
    ] as const) {
      await choose(user, label)

      expect(await screen.findByText(`Збережено: «${label}».`)).toBeInTheDocument()
      expect(chosen()).toBe(label)
      expect(apiRequest).toHaveBeenLastCalledWith('/me/reading-statuses/w-1', {
        method: 'PUT',
        body: { status },
        schema: expect.anything() as unknown,
      })
    }

    unmount()
    // A new client is a new page load: nothing is cached, so the value comes from a fresh GET.
    renderPanel()

    await waitFor(() => {
      expect(chosen()).toBe('Прочитано')
    })
    expect(apiRequest).toHaveBeenLastCalledWith('/me/reading-statuses/w-1', {
      schema: expect.anything() as unknown,
    })
  })

  it('choosing the current status sends nothing', async () => {
    const user = userEvent.setup()

    stored = 'READING'
    renderPanel()
    await screen.findByRole('radiogroup', { name: FIELD })
    await waitFor(() => {
      expect(chosen()).toBe('Читаю')
    })
    await choose(user, 'Читаю')

    expect(puts()).toHaveLength(0)
  })

  it('is one Tab stop in the domain order; arrow keys move along it and choose', async () => {
    const user = userEvent.setup()

    renderPanel()
    await screen.findByRole('radiogroup', { name: FIELD })

    expect(
      within(group())
        .getAllByRole('radio')
        .map((radio) => radio.closest('label')?.textContent),
    ).toEqual(['Не прочитано', 'Читаю', 'Прочитано'])

    await user.tab()
    expect(within(group()).getByRole('radio', { name: 'Не прочитано' })).toHaveFocus()
    expect(puts()).toHaveLength(0)

    await user.keyboard('{ArrowRight}')

    expect(await screen.findByText('Збережено: «Читаю».')).toBeInTheDocument()
    expect(within(group()).getByRole('radio', { name: 'Читаю' })).toHaveFocus()
  })

  it('is a radiogroup named by the visible heading; each option is a radio with its checked state', async () => {
    stored = 'READING'
    renderPanel()

    const heading = screen.getByRole('heading', { level: 2, name: FIELD })

    await waitFor(() => {
      expect(chosen()).toBe('Читаю')
    })
    expect(group()).toHaveAttribute('aria-labelledby', heading.id)
    expect(within(group()).getByRole('radio', { name: 'Не прочитано' })).not.toBeChecked()
    expect(within(group()).getByRole('radio', { name: 'Читаю' })).toBeChecked()
    expect(within(group()).getByRole('radio', { name: 'Прочитано' })).not.toBeChecked()
  })

  it('ArrowLeft moves back along the group and saves the status it lands on', async () => {
    const user = userEvent.setup()

    stored = 'READ'
    renderPanel()
    await waitFor(() => {
      expect(chosen()).toBe('Прочитано')
    })

    await user.tab()
    expect(within(group()).getByRole('radio', { name: 'Прочитано' })).toHaveFocus()

    await user.keyboard('{ArrowLeft}')

    expect(await screen.findByText('Збережено: «Читаю».')).toBeInTheDocument()
    expect(within(group()).getByRole('radio', { name: 'Читаю' })).toHaveFocus()
    expect(stored).toBe('READING')
  })

  it('while a save is in flight the group is busy, keeps the focus and ignores another choice', async () => {
    const user = userEvent.setup()
    let finish: (value: unknown) => void = () => undefined

    renderPanel()
    await screen.findByRole('radiogroup', { name: FIELD })

    apiRequest.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    await choose(user, 'Читаю')

    expect(screen.getByText('Зберігаю…')).toBeInTheDocument()
    expect(group()).toHaveAttribute('aria-busy', 'true')
    expect(within(group()).getByRole('radio', { name: 'Читаю' })).toHaveFocus()

    await choose(user, 'Прочитано')
    expect(puts()).toHaveLength(1)
    expect(chosen()).toBe('Читаю')

    finish({ workId: 'w-1', status: 'READING' })

    expect(await screen.findByText('Збережено: «Читаю».')).toBeInTheDocument()
    expect(group()).not.toHaveAttribute('aria-busy')
  })

  it('a failed save keeps the confirmed status and a retry re-sends the attempted one', async () => {
    const user = userEvent.setup()

    stored = 'NOT_READ'
    renderPanel()
    await screen.findByRole('radiogroup', { name: FIELD })

    apiRequest.mockRejectedValueOnce(apiError('Сервер недоступний'))
    await choose(user, 'Прочитано')

    expect(await screen.findByRole('alert')).toHaveTextContent('Сервер недоступний')
    expect(chosen()).toBe('Не прочитано')

    await user.click(screen.getByRole('button', { name: 'Спробувати ще раз' }))

    expect(await screen.findByText('Збережено: «Прочитано».')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Спробувати ще раз' })).not.toBeInTheDocument()
    expect(stored).toBe('READ')
  })

  it('a failed load shows an error, not «not set», with a retry that loads the status', async () => {
    const user = userEvent.setup()

    apiRequest.mockRejectedValueOnce(apiError('Немає звʼязку'))
    renderPanel()

    expect(await screen.findByRole('alert')).toHaveTextContent('Немає звʼязку')
    expect(screen.queryByRole('radiogroup', { name: FIELD })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Спробувати ще раз' }))

    expect(await screen.findByRole('radiogroup', { name: FIELD })).toBeInTheDocument()
    expect(chosen()).toBeNull()
  })

  it('shows the «Була позичена» tag from wasBorrowed, independent of the status', async () => {
    const user = userEvent.setup()

    wasBorrowed = true
    renderPanel()

    expect(await screen.findByText('Була позичена')).toBeInTheDocument()

    await choose(user, 'Читаю')
    await screen.findByText('Збережено: «Читаю».')

    expect(screen.getByText('Була позичена')).toBeInTheDocument()
  })

  it('a guest gets no card and no request', () => {
    useSession.mockReturnValue({ state: { status: 'guest' } })
    renderPanel()

    expect(screen.queryByRole('heading', { name: FIELD })).not.toBeInTheDocument()
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
    expect(apiRequest).not.toHaveBeenCalled()
  })

  it('asks only the viewer-scoped /me route — no user id is ever sent (R-8)', async () => {
    const user = userEvent.setup()

    renderPanel()
    await screen.findByRole('radiogroup', { name: FIELD })
    await choose(user, 'Читаю')
    await screen.findByText('Збережено: «Читаю».')

    for (const [path, options] of apiRequest.mock.calls as [string, RequestOptions?][]) {
      expect(path).toBe('/me/reading-statuses/w-1')
      expect(Object.keys(options?.body ?? {})).not.toContain('userId')
    }
  })
})
