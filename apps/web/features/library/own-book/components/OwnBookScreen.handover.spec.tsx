/** @jest-environment jsdom */

import '@testing-library/jest-dom'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  anonymousHistoryEntrySchema,
  type HistoryEntry,
  type Me,
  type OwnBookResponse,
} from '@bookswap/shared'
import { ApiRequestError } from '@/app/lib/api'
import { withQueryClient } from '@/app/lib/test-query-client'
import { chooseOption } from '@/components/Form/test-choose-option'
import { ToastProvider } from '@/components/ui/toast'
import { MARTA, namedEntry, ownBookFixture } from '../own-book.test-helpers'
import { OwnBookScreen } from './OwnBookScreen'

// jsdom has no `PointerEvent`; Base UI builds one when a combobox option or the backdrop is pressed.
window.PointerEvent ??= class PointerEvent extends MouseEvent {} as typeof window.PointerEvent

jest.mock('@/app/lib/api', () => {
  const actual = jest.requireActual<typeof import('@/app/lib/api')>('@/app/lib/api')

  return { ...actual, apiRequest: jest.fn() }
})

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
}))

jest.mock('@/app/lib/use-session', () => ({ useSession: jest.fn() }))

jest.mock('@/features/reading-status/index.client', () => ({
  ReadingStatusCard: () => null,
}))

const { apiRequest } = jest.requireMock<{ apiRequest: jest.Mock }>('@/app/lib/api')
const { useSession } = jest.requireMock<{ useSession: jest.Mock }>('@/app/lib/use-session')

const GET_PATH = '/me/library/copies/copy-1'
const HISTORY_PATH = '/copies/copy-1/history'

const CONTACT = {
  id: 'contact-1',
  alias: 'Синтетичний Гість',
  ownerInformedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
}

const FRIEND = {
  user: MARTA,
  friendsSince: '2026-01-01T00:00:00.000Z',
  bookCount: 0,
  activeLoan: null,
}

interface Deferred {
  promise: Promise<unknown>
  resolve: (value: unknown) => void
  reject: (error: unknown) => void
}

function deferred(): Deferred {
  let resolve!: (value: unknown) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<unknown>((res, rej) => {
    resolve = res
    reject = rej
  })

  return { promise, resolve, reject }
}

interface Post {
  path: string
  body: unknown
  answer: Deferred
}

let stored: OwnBookResponse
let entries: HistoryEntry[]
/** Every POST waits here until the test answers it: the "server" is slow on purpose. */
let posts: Post[]

function serve(): void {
  apiRequest.mockImplementation(
    (path: string, options: { method?: string; body?: unknown } = {}) => {
      if ((options.method ?? 'GET') === 'POST') {
        const answer = deferred()

        posts.push({ path, body: options.body, answer })

        return answer.promise
      }

      if (path === GET_PATH) return Promise.resolve(stored)
      if (path === HISTORY_PATH) return Promise.resolve({ copy: { id: 'copy-1' }, entries })
      if (path === '/me/external-borrowers') return Promise.resolve({ contacts: [CONTACT] })
      if (path === '/friends') return Promise.resolve({ friends: [FRIEND] })
      if (path === '/friends/requests') return Promise.resolve({ incoming: [], outgoing: [] })

      return Promise.reject(new Error(`unexpected ${options.method ?? 'GET'} ${path}`))
    },
  )
}

const reads = (path: string): number =>
  apiRequest.mock.calls.filter(
    ([callPath, options]) =>
      callPath === path &&
      ((options as { method?: string } | undefined)?.method ?? 'GET') === 'GET',
  ).length

/** An open loan to a guest, as `GET /copies/:id/history` lists it to the owner: no name, no id. */
function guestEntry(
  status: 'PENDING_CONFIRMATION' | 'HANDED_OVER',
  guestEvidence: 'AWAITING_GUEST' | 'OWNER_STATEMENT',
): HistoryEntry {
  return anonymousHistoryEntrySchema.parse({
    names: false,
    status,
    isOverdue: false,
    origin: 'RECORDED_GUEST',
    guestEvidence,
    requestedAt: null,
    respondedAt: null,
    handedAt: '2026-12-01T10:00:00.000Z',
    returnedAt: null,
    dueAt: null,
  })
}

/** The server after `POST /guest-loan-confirmations`: held for the guest, who has not answered yet. */
function guestConfirmationRequested(): void {
  stored = ownBookFixture({ status: 'RESERVED', isHome: false, holder: null, activeLoan: null })
  entries = [guestEntry('PENDING_CONFIRMATION', 'AWAITING_GUEST')]
}

/** The server after `POST /loans/guest`: with the guest, on the owner's word alone. */
function guestLoanRecorded(): void {
  stored = ownBookFixture({ status: 'LENT_OUT', isHome: false, holder: null, activeLoan: null })
  entries = [guestEntry('HANDED_OVER', 'OWNER_STATEMENT')]
}

/** The server after `POST /loans/recorded`: still counted at home until the friend confirms. */
function recordedForMarta(): void {
  stored = ownBookFixture({
    status: 'RESERVED',
    isHome: true,
    holder: null,
    activeLoan: { id: 'loan-new', status: 'PENDING_CONFIRMATION', counterpart: MARTA },
  })
  entries = [
    namedEntry({
      loanId: 'loan-new',
      origin: 'RECORDED_EXISTING',
      status: 'PENDING_CONFIRMATION',
      handedAt: '2026-12-01T10:00:00.000Z',
      returnedAt: null,
      dueAt: null,
    }),
  ]
}

async function answer(post: Post, settle: () => void): Promise<void> {
  await act(async () => {
    settle()
    await post.answer.promise.catch(() => undefined)
  })
}

async function lastPost(): Promise<Post> {
  await waitFor(() => {
    expect(posts.length).toBeGreaterThan(0)
  })

  const post = posts.at(-1)

  if (post === undefined) throw new Error('no POST yet')

  return post
}

type User = ReturnType<typeof userEvent.setup>

const backdrop = (): Element => {
  const element = document.querySelector('[data-slot="dialog-overlay"]')

  if (element === null) throw new Error('no dialog backdrop')

  return element
}

/** The dialog's «×». After a confirmation request the form has its own «Закрити форму» button too. */
const crossOf = (dialog: HTMLElement): Element => {
  const element = dialog.querySelector('[data-slot="dialog-close"]')

  if (element === null) throw new Error('no «×» in the dialog')

  return element
}

/** Tries every way out of a dialog but its own «Скасувати»: Esc, «×», a press on the backdrop. */
async function tryToClose(user: User, dialog: HTMLElement): Promise<void> {
  await user.keyboard('{Escape}')
  await user.click(crossOf(dialog))
  await user.click(backdrop())
}

async function openGuestForm(user: User): Promise<HTMLElement> {
  await user.click(await screen.findByRole('button', { name: 'Позичити гостю' }))

  const dialog = await screen.findByRole('dialog', { name: 'Позичити гостю' })

  await chooseOption(user, 'Кому віддали', 'Синтетичний Гість')
  await user.type(within(dialog).getByLabelText('Коли віддали'), '2026-12-01')

  return dialog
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

beforeEach(() => {
  jest.clearAllMocks()
  apiRequest.mockReset()
  stored = ownBookFixture()
  entries = []
  posts = []
  serve()
  useSession.mockReturnValue({
    state: {
      status: 'authenticated',
      user: { id: 'owner-1' } as Me,
      features: { guestLoans: true },
    },
    reload: jest.fn(),
  })
})

describe('OwnBookScreen: the guest loan form', () => {
  it('shows the copy’s own book as already chosen', async () => {
    const user = userEvent.setup()

    renderScreen()
    await user.click(await screen.findByRole('button', { name: 'Позичити гостю' }))

    const dialog = await screen.findByRole('dialog', { name: 'Позичити гостю' })
    const book = await within(dialog).findByRole('group', { name: 'Книжка' })
    // The drawn cover repeats the title, hidden from assistive tech: only the card's text counts.
    const visualOnly = '[aria-hidden="true"], [aria-hidden="true"] *'

    expect(within(book).getByText('Кобзар', { ignore: visualOnly })).toBeVisible()
    expect(within(book).getByText('Тарас Шевченко', { ignore: visualOnly })).toBeVisible()
  })
})

describe('OwnBookScreen: a guest’s confirmation request', () => {
  it('cannot be closed while the request runs, then leads to the guest’s link', async () => {
    const user = userEvent.setup()

    renderScreen()

    const dialog = await openGuestForm(user)

    await user.click(
      within(dialog).getByRole('button', { name: 'Записати й попросити підтвердження гостя' }),
    )

    const post = await lastPost()

    expect(post.path).toBe('/guest-loan-confirmations')
    await tryToClose(user, dialog)
    expect(screen.getByRole('dialog', { name: 'Позичити гостю' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Скасувати' })).toBeDisabled()

    await answer(post, () => {
      guestConfirmationRequested()
      post.answer.resolve({ confirmation: { id: 'conf-new' } })
    })

    expect(
      await within(dialog).findByRole('link', { name: 'Видати посилання гостю' }),
    ).toHaveAttribute('href', '/loans/guest?confirmationId=conf-new')
    expect(screen.getByRole('dialog', { name: 'Позичити гостю' })).toBeInTheDocument()
  })

  it('rereads the copy and its history while open, so «×» leaves the book away with the guest loans', async () => {
    const user = userEvent.setup()

    renderScreen()

    const dialog = await openGuestForm(user)
    const copyReads = reads(GET_PATH)
    const historyReads = reads(HISTORY_PATH)

    await user.click(
      within(dialog).getByRole('button', { name: 'Записати й попросити підтвердження гостя' }),
    )

    const post = await lastPost()

    await answer(post, () => {
      guestConfirmationRequested()
      post.answer.resolve({ confirmation: { id: 'conf-new' } })
    })

    expect(
      await within(dialog).findByRole('link', { name: 'Видати посилання гостю' }),
    ).toHaveAttribute('href', '/loans/guest?confirmationId=conf-new')
    await waitFor(() => {
      expect(reads(GET_PATH)).toBeGreaterThan(copyReads)
      expect(reads(HISTORY_PATH)).toBeGreaterThan(historyReads)
    })
    // Both were read again before anything closed the dialog.
    expect(screen.getByRole('dialog', { name: 'Позичити гостю' })).toBeInTheDocument()

    await user.click(crossOf(dialog))

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Позичити гостю' })).not.toBeInTheDocument()
    })
    expect(screen.getByRole('heading', { name: 'Книжка не вдома' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Гостьові позики' })).toHaveAttribute(
      'href',
      '/loans/guest',
    )
    expect(screen.queryByRole('link', { name: 'Відкрити позику' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Позичити гостю' })).not.toBeInTheDocument()

    const history = screen.getByRole('region', { name: 'Історія позик' })

    expect(within(history).getByText('Гість')).toBeInTheDocument()
    expect(within(history).getByText('Чекає підтвердження')).toBeInTheDocument()
  })

  it.each([
    ['Esc', (user: User) => user.keyboard('{Escape}')],
    ['the backdrop', (user: User) => user.click(backdrop())],
  ])('is just as fresh when closed with %s after the request', async (_way, close) => {
    const user = userEvent.setup()

    renderScreen()

    const dialog = await openGuestForm(user)

    await user.click(
      within(dialog).getByRole('button', { name: 'Записати й попросити підтвердження гостя' }),
    )

    const post = await lastPost()

    await answer(post, () => {
      guestConfirmationRequested()
      post.answer.resolve({ confirmation: { id: 'conf-new' } })
    })
    await within(dialog).findByRole('link', { name: 'Видати посилання гостю' })
    await close(user)

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Позичити гостю' })).not.toBeInTheDocument()
    })
    expect(await screen.findByRole('link', { name: 'Гостьові позики' })).toBeInTheDocument()
  })

  it('keeps the form and its fields after a refusal, and the retry goes through', async () => {
    const user = userEvent.setup()

    renderScreen()

    const dialog = await openGuestForm(user)
    const ask = within(dialog).getByRole('button', {
      name: 'Записати й попросити підтвердження гостя',
    })

    await user.click(ask)

    const refused = await lastPost()

    await answer(refused, () => {
      refused.answer.reject(
        new ApiRequestError(409, { code: 'CONFLICT', message: 'Примірник не вільний' }),
      )
    })

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Примірник не вільний')
    expect(within(dialog).getByLabelText('Коли віддали')).toHaveValue('2026-12-01')
    expect(within(dialog).getByRole('combobox', { name: 'Кому віддали' })).toHaveTextContent(
      'Синтетичний Гість',
    )
    expect(ask).toBeEnabled()

    await user.click(ask)

    const retried = await lastPost()

    expect(retried).not.toBe(refused)
    expect(retried.body).toEqual(refused.body)

    await answer(retried, () => {
      guestConfirmationRequested()
      retried.answer.resolve({ confirmation: { id: 'conf-new' } })
    })

    expect(
      await within(dialog).findByRole('link', { name: 'Видати посилання гостю' }),
    ).toBeInTheDocument()
  })
})

describe('OwnBookScreen: a guest loan recorded at once', () => {
  it('stays open while it is written, then closes and shows the way to the guest loans', async () => {
    const user = userEvent.setup()

    renderScreen()

    const dialog = await openGuestForm(user)

    await user.click(within(dialog).getByRole('button', { name: 'Записати гостьову позику' }))

    const post = await lastPost()

    expect(post.path).toBe('/loans/guest')
    await tryToClose(user, dialog)
    expect(screen.getByRole('dialog', { name: 'Позичити гостю' })).toBeInTheDocument()

    await answer(post, () => {
      guestLoanRecorded()
      post.answer.resolve({ loan: { id: 'guest-loan-1' } })
    })

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Позичити гостю' })).not.toBeInTheDocument()
    })
    expect(await screen.findByRole('link', { name: 'Гостьові позики' })).toHaveAttribute(
      'href',
      '/loans/guest',
    )
  })
})

describe('OwnBookScreen: a handover to a friend', () => {
  it('stays open while it is written, then the copy shows the loan to open by its id', async () => {
    const user = userEvent.setup()

    renderScreen()

    await user.click(await screen.findByRole('button', { name: 'Записати передачу' }))

    const dialog = await screen.findByRole('dialog', { name: 'Записати передачу' })

    await chooseOption(user, 'Кому віддали', 'Марта Коваль')
    await user.type(within(dialog).getByLabelText('Коли віддали'), '2026-12-01')
    await user.click(within(dialog).getByRole('button', { name: 'Записати передачу' }))

    const post = await lastPost()

    expect(post.path).toBe('/loans/recorded')
    await tryToClose(user, dialog)
    expect(screen.getByRole('dialog', { name: 'Записати передачу' })).toBeInTheDocument()

    await answer(post, () => {
      recordedForMarta()
      post.answer.resolve({ loan: { id: 'loan-new' } })
    })

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Записати передачу' })).not.toBeInTheDocument()
    })
    expect(await screen.findByText('Передачу записано')).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { name: 'Передачу записано: Марта Коваль' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Відкрити позику' })).toHaveAttribute(
      'href',
      '/loans?loanId=loan-new&role=owner',
    )
    expect(screen.queryByRole('link', { name: 'Гостьові позики' })).not.toBeInTheDocument()
  })
})
