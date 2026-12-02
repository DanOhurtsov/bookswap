/** @jest-environment jsdom */

import '@testing-library/jest-dom'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  LIBRARY_LIMITS,
  type HistoryEntry,
  type Me,
  type OwnBookResponse,
  type UpdateCopyRequest,
} from '@bookswap/shared'
import { ApiRequestError } from '@/app/lib/api'
import { withQueryClient } from '@/app/lib/test-query-client'
import { ToastProvider } from '@/components/ui/toast'
import { MARTA, namedEntry, ownBookFixture } from '../own-book.test-helpers'
import { OwnBookScreen } from './OwnBookScreen'

// jsdom has no `PointerEvent`; Base UI builds one when a switch or a menu item is clicked.
window.PointerEvent ??= class PointerEvent extends MouseEvent {} as typeof window.PointerEvent

jest.mock('@/app/lib/api', () => {
  const actual = jest.requireActual<typeof import('@/app/lib/api')>('@/app/lib/api')

  return { ...actual, apiRequest: jest.fn() }
})

const mockReplace = jest.fn()
const mockPush = jest.fn()

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush }),
}))

jest.mock('@/app/lib/use-session', () => ({ useSession: jest.fn() }))

jest.mock('@/features/reading-status/index.client', () => ({
  ReadingStatusPanel: ({ workId }: { workId: string }) => <p>Панель статусу читання: {workId}</p>,
}))

// The handover form is the shelf's, with its own specs; here only how the page opens and hears it.
jest.mock('@/features/library/own-library/index.client', () => ({
  ...jest.requireActual<object>('@/features/library/own-library/index.client'),
  RecordExistingLoanForm: ({ onRecorded }: { onRecorded: () => Promise<void> }) => (
    <button type="button" onClick={() => void onRecorded()}>
      Форма запису передачі
    </button>
  ),
}))

const { apiRequest } = jest.requireMock<{ apiRequest: jest.Mock }>('@/app/lib/api')
const { useSession } = jest.requireMock<{ useSession: jest.Mock }>('@/app/lib/use-session')

const GET_PATH = '/me/library/copies/copy-1'
const HISTORY_PATH = '/copies/copy-1/history'
const COPY_PATH = '/me/library/copy-1'

interface RequestOptions {
  method?: string
  body?: UpdateCopyRequest
}

let stored: OwnBookResponse
let entries: HistoryEntry[]

/** A tiny in-memory server: a GET returns what the last PATCH stored. */
function serve(): void {
  apiRequest.mockImplementation((path: string, options: RequestOptions = {}) => {
    const method = options.method ?? 'GET'

    if (path === COPY_PATH && method === 'PATCH' && options.body !== undefined) {
      stored = { ...stored, copy: { ...stored.copy, ...options.body } }

      return Promise.resolve({ copy: stored.copy })
    }

    if (path === `${COPY_PATH}/archive` && method === 'POST') {
      return Promise.resolve({ copy: stored.copy })
    }

    if (path === GET_PATH) return Promise.resolve(stored)

    if (path === HISTORY_PATH) {
      return Promise.resolve({ copy: { id: 'copy-1' }, entries })
    }

    return Promise.reject(new Error(`unexpected ${method} ${path}`))
  })
}

const ERROR_CODES = { 404: 'NOT_FOUND', 409: 'CONFLICT', 503: 'INTERNAL_ERROR' } as const

function apiError(status: keyof typeof ERROR_CODES, message: string): ApiRequestError {
  return new ApiRequestError(status, { code: ERROR_CODES[status], message })
}

function calls(method: string, path?: string): unknown[][] {
  return apiRequest.mock.calls.filter(
    ([callPath, options]) =>
      ((options as RequestOptions | undefined)?.method ?? 'GET') === method &&
      (path === undefined || callPath === path),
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

async function openEdit(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await user.click(await screen.findByRole('button', { name: 'Редагувати' }))

  return screen.findByRole('dialog', { name: 'Редагувати примірник' })
}

beforeAll(() => {
  // jsdom has no modal dialogs: `showModal()` and `close()` only toggle `open`.
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open')
  }
})

beforeEach(() => {
  jest.clearAllMocks()
  apiRequest.mockReset()
  stored = ownBookFixture()
  entries = [namedEntry()]
  serve()
  useSession.mockReturnValue({
    state: { status: 'authenticated', user: { id: 'owner-1' } as Me },
    reload: jest.fn(),
  })
})

describe('OwnBookScreen: the owner’s page of one copy', () => {
  it('shows the book, its state, the facts, the private note and the reading status of the work', async () => {
    renderScreen()

    expect(await screen.findByRole('heading', { name: 'Кобзар', level: 1 })).toBeInTheDocument()
    expect(screen.getByText('Тарас Шевченко', { selector: 'p' })).toBeInTheDocument()
    expect(screen.getByText('Вдома')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Книжка вдома' })).toBeInTheDocument()
    expect(screen.getByText('Добрий стан')).toBeInTheDocument()
    expect(screen.getByText('з автографом')).toBeInTheDocument()
    expect(screen.getByText('Бачите лише ви')).toBeInTheDocument()
    // The status belongs to the work (one for every copy), so the panel is given the work's id.
    expect(screen.getByText('Панель статусу читання: work-1')).toBeInTheDocument()
    expect(apiRequest).toHaveBeenCalledWith(GET_PATH, expect.anything())
  })

  it('links to the general page of the book, back to the library and to the whole history', async () => {
    renderScreen()

    expect(await screen.findByRole('link', { name: 'Загальна сторінка книги' })).toHaveAttribute(
      'href',
      '/works/work-1',
    )
    expect(screen.getByRole('link', { name: 'Моя бібліотека' })).toHaveAttribute('href', '/library')
    expect(screen.getByRole('link', { name: 'Уся історія' })).toHaveAttribute(
      'href',
      '/copies/copy-1/history',
    )
  })

  it('says there is no note and opens the edit form to add one', async () => {
    const user = userEvent.setup()

    stored = ownBookFixture({ note: null })
    renderScreen()

    expect(await screen.findByText('Нотатки немає.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Додати нотатку' }))

    expect(await screen.findByRole('textbox', { name: 'Нотатка' })).toHaveValue('')
  })

  it('lists who has had the copy, each name a way to the friend', async () => {
    renderScreen()

    const history = await screen.findByRole('region', { name: 'Історія позик' })

    expect(await within(history).findByText(/^Позичали 1 раз/)).toBeInTheDocument()
    expect(within(history).getByRole('link', { name: /Марта Коваль/ })).toHaveAttribute(
      'href',
      '/u/marta',
    )
    expect(within(history).getByText('Повернено вчасно')).toBeInTheDocument()
  })

  it('says nobody has had it yet when the history is empty', async () => {
    entries = []
    renderScreen()

    expect(await screen.findByText('Цю книжку ще нікому не позичали.')).toBeInTheDocument()
  })

  it('keeps a history that fails to load inside its card, with a retry', async () => {
    const user = userEvent.setup()

    apiRequest.mockImplementation((path: string) =>
      path === HISTORY_PATH
        ? Promise.reject(apiError(503, 'Історія недоступна'))
        : Promise.resolve(stored),
    )
    renderScreen()

    const history = await screen.findByRole('region', { name: 'Історія позик' })

    expect(await within(history).findByRole('alert')).toHaveTextContent('Історія недоступна')
    expect(screen.getByRole('heading', { name: 'Кобзар', level: 1 })).toBeInTheDocument()

    serve()
    await user.click(within(history).getByRole('button', { name: 'Спробувати ще раз' }))

    expect(await within(history).findByText(/^Позичали 1 раз/)).toBeInTheDocument()
  })
})

describe('OwnBookScreen: a copy that is with a friend', () => {
  beforeEach(() => {
    stored = ownBookFixture({
      status: 'LENT_OUT',
      isHome: false,
      holder: MARTA,
      activeLoan: { id: 'loan-9', status: 'HANDED_OVER', counterpart: MARTA },
    })
    entries = [
      namedEntry({
        loanId: 'loan-9',
        status: 'HANDED_OVER',
        returnedAt: null,
        handedAt: '2026-11-01T10:00:00.000Z',
        dueAt: '2026-11-20',
        isOverdue: true,
      }),
    ]
  })

  it('names the reader, says the term has passed and opens the loan', async () => {
    renderScreen()

    expect(await screen.findByText('Прострочено')).toBeInTheDocument()
    expect(
      await screen.findByText('Читає: Марта Коваль. Термін повернення минув 20.11.2026.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Відкрити позику' })).toHaveAttribute(
      'href',
      '/loans?loanId=loan-9&role=owner',
    )
  })

  it('locks «Можна попросити» with the reason and offers no archive or delete', async () => {
    renderScreen()

    const toggle = await screen.findByRole('switch', { name: 'Можна попросити' })

    expect(toggle).toBeDisabled()
    expect(screen.getByText('Поки книжка не вдома, змінити не можна.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Інші дії з книжкою' })).not.toBeInTheDocument()
  })
})

describe('OwnBookScreen: editing the copy', () => {
  it('saves condition, visibility, note and day in one PATCH, shows it at once and asks again', async () => {
    const user = userEvent.setup()

    renderScreen()

    const dialog = await openEdit(user)
    const box = within(dialog).getByRole('textbox', { name: 'Нотатка' })

    expect(box).toHaveValue('з автографом')

    await user.click(within(dialog).getByRole('radio', { name: 'Потерта' }))
    await user.click(within(dialog).getByRole('radio', { name: 'Лише мені' }))
    await user.clear(box)
    await user.type(box, 'обіцяла до Різдва')
    await user.click(within(dialog).getByRole('button', { name: 'Зберегти' }))

    expect(await screen.findByText('Зміни збережено')).toBeInTheDocument()
    expect(screen.getByText('обіцяла до Різдва')).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Редагувати примірник' })).not.toBeInTheDocument()
    expect(apiRequest).toHaveBeenCalledWith(
      COPY_PATH,
      expect.objectContaining({
        method: 'PATCH',
        body: {
          condition: 'WORN',
          visibility: 'PRIVATE',
          note: 'обіцяла до Різдва',
          acquiredAt: '2026-03-01',
        },
      }),
    )
    // The entry was invalidated: the page read the copy again after the write.
    await waitFor(() => {
      expect(calls('GET', GET_PATH).length).toBeGreaterThanOrEqual(2)
    })
  })

  it('clears the note when the box is emptied', async () => {
    const user = userEvent.setup()

    renderScreen()

    const dialog = await openEdit(user)

    await user.clear(within(dialog).getByRole('textbox', { name: 'Нотатка' }))
    await user.click(within(dialog).getByRole('button', { name: 'Зберегти' }))

    expect(await screen.findByText('Нотатки немає.')).toBeInTheDocument()
    expect(apiRequest).toHaveBeenCalledWith(
      COPY_PATH,
      expect.objectContaining({ body: expect.objectContaining({ note: null }) }),
    )
  })

  it('refuses a note over the limit before any request, with the contract’s limit in the message', async () => {
    const user = userEvent.setup()

    renderScreen()

    const dialog = await openEdit(user)
    const box = within(dialog).getByRole('textbox', { name: 'Нотатка' })

    await user.clear(box)
    await user.click(box)
    await user.paste('я'.repeat(LIBRARY_LIMITS.noteMax + 1))
    await user.click(within(dialog).getByRole('button', { name: 'Зберегти' }))

    expect(
      await within(dialog).findByText(/Нотатка задовга: не більше 1000 символів/),
    ).toBeVisible()
    expect(calls('PATCH')).toHaveLength(0)
  })

  it('keeps the form open with the draft and shows the error when the save fails', async () => {
    const user = userEvent.setup()

    renderScreen()

    const dialog = await openEdit(user)

    apiRequest.mockImplementation((path: string, options: RequestOptions = {}) =>
      options.method === 'PATCH'
        ? Promise.reject(apiError(503, 'Сервіс недоступний'))
        : path === HISTORY_PATH
          ? Promise.resolve({ copy: { id: 'copy-1' }, entries })
          : Promise.resolve(stored),
    )

    const box = within(dialog).getByRole('textbox', { name: 'Нотатка' })

    await user.clear(box)
    await user.type(box, 'нова нотатка')
    await user.click(within(dialog).getByRole('button', { name: 'Зберегти' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Сервіс недоступний')
    expect(box).toHaveValue('нова нотатка')
    expect(within(dialog).getByRole('button', { name: 'Зберегти' })).toBeEnabled()
  })

  it('shows what was saved even when the refresh after the save fails', async () => {
    const user = userEvent.setup()

    renderScreen()

    const dialog = await openEdit(user)

    apiRequest.mockImplementation((_path: string, options: RequestOptions = {}) =>
      options.method === 'PATCH'
        ? Promise.resolve({ copy: { ...stored.copy, note: 'збережена' } })
        : Promise.reject(apiError(503, 'Сервіс недоступний')),
    )

    const box = within(dialog).getByRole('textbox', { name: 'Нотатка' })

    await user.clear(box)
    await user.type(box, 'збережена')
    await user.click(within(dialog).getByRole('button', { name: 'Зберегти' }))

    expect(await screen.findByText('збережена')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Кобзар', level: 1 })).toBeInTheDocument()
  })

  it('drops the draft on cancel and sends nothing', async () => {
    const user = userEvent.setup()

    renderScreen()

    let dialog = await openEdit(user)

    await user.type(within(dialog).getByRole('textbox', { name: 'Нотатка' }), ' додаток')
    await user.click(within(dialog).getByRole('button', { name: 'Скасувати' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Редагувати примірник' })).not.toBeInTheDocument()
    })
    expect(calls('PATCH')).toHaveLength(0)

    dialog = await openEdit(user)

    expect(within(dialog).getByRole('textbox', { name: 'Нотатка' })).toHaveValue('з автографом')
  })
})

describe('OwnBookScreen: the copy’s own actions', () => {
  it('«Можна попросити» switches the owner’s status, and the state follows', async () => {
    const user = userEvent.setup()

    renderScreen()

    const toggle = await screen.findByRole('switch', { name: 'Можна попросити' })

    expect(toggle).toHaveAttribute('aria-checked', 'true')

    await user.click(toggle)

    expect(await screen.findByText('Книжку тимчасово не даєте')).toBeInTheDocument()
    expect(apiRequest).toHaveBeenCalledWith(
      COPY_PATH,
      expect.objectContaining({ method: 'PATCH', body: { status: 'UNAVAILABLE' } }),
    )
    expect(await screen.findByText('Тимчасово не даю')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Можна попросити' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
  })

  it('archives after a confirmation and leads to the archive, where it can be restored', async () => {
    const user = userEvent.setup()

    renderScreen()

    await user.click(await screen.findByRole('button', { name: 'Інші дії з книжкою' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Архівувати' }))
    await user.click(await screen.findByRole('button', { name: 'Перенести в архів' }))

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/library?view=archive')
    })
    expect(calls('POST', `${COPY_PATH}/archive`)).toHaveLength(1)
    expect(await screen.findByText('Книжку перенесено в архів')).toBeInTheDocument()
  })

  it('shows the server’s refusal to delete a copy with history and stays on the page', async () => {
    const user = userEvent.setup()

    renderScreen()

    await screen.findByRole('heading', { name: 'Кобзар', level: 1 })
    apiRequest.mockImplementation((path: string, options: RequestOptions = {}) =>
      options.method === 'DELETE'
        ? Promise.reject(apiError(409, 'Примірник має історію позичань'))
        : path === HISTORY_PATH
          ? Promise.resolve({ copy: { id: 'copy-1' }, entries })
          : Promise.resolve(stored),
    )

    await user.click(screen.getByRole('button', { name: 'Інші дії з книжкою' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Видалити' }))
    await user.click(await screen.findByRole('button', { name: 'Видалити' }))

    expect(await screen.findByText('Примірник має історію позичань')).toBeInTheDocument()
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('records a handover with the shelf’s form, then reads the copy and its history again', async () => {
    const user = userEvent.setup()

    renderScreen()

    await user.click(await screen.findByRole('button', { name: 'Записати передачу' }))
    await user.click(await screen.findByRole('button', { name: 'Форма запису передачі' }))

    expect(await screen.findByText('Передачу записано')).toBeInTheDocument()
    await waitFor(() => {
      expect(calls('GET', GET_PATH).length).toBeGreaterThanOrEqual(2)
      expect(calls('GET', HISTORY_PATH).length).toBeGreaterThanOrEqual(2)
    })
  })
})

describe('OwnBookScreen: other states', () => {
  it('shows "not found" for a copy that is not the owner’s, without retrying or leaking data', async () => {
    apiRequest.mockImplementation(() => Promise.reject(apiError(404, 'Примірника не знайдено')))
    renderScreen()

    expect(await screen.findByRole('heading', { name: 'Книжку не знайдено' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'До моєї бібліотеки' })).toHaveAttribute(
      'href',
      '/library',
    )
    expect(screen.queryByRole('button', { name: 'Спробувати ще раз' })).not.toBeInTheDocument()
    expect(apiRequest).toHaveBeenCalledTimes(1)
  })

  it('shows a load failure with a retry that asks again', async () => {
    const user = userEvent.setup()

    apiRequest.mockImplementationOnce(() => Promise.reject(apiError(503, 'Сервіс недоступний')))
    renderScreen()

    expect(await screen.findByRole('alert')).toHaveTextContent('Сервіс недоступний')

    await user.click(screen.getByRole('button', { name: 'Спробувати ще раз' }))

    expect(await screen.findByRole('heading', { name: 'Кобзар', level: 1 })).toBeInTheDocument()
  })

  it('sends a guest to the login page and asks for no copy', async () => {
    useSession.mockReturnValue({ state: { status: 'guest' }, reload: jest.fn() })
    window.history.replaceState(null, '', '/library/copy-1#note')
    renderScreen()

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/login?returnTo=%2Flibrary%2Fcopy-1%23note')
    })
    expect(apiRequest).not.toHaveBeenCalled()
  })

  it('does not call a failed session check "signed out": it offers a retry and asks for nothing', async () => {
    const reload = jest.fn()

    useSession.mockReturnValue({ state: { status: 'error', message: 'Сесія недоступна' }, reload })
    renderScreen()

    expect(screen.getByRole('alert')).toHaveTextContent('Сесія недоступна')
    expect(mockReplace).not.toHaveBeenCalled()
    expect(apiRequest).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Спробувати ще раз' }))

    expect(reload).toHaveBeenCalledTimes(1)
  })
})
