/** @jest-environment jsdom */

import '@testing-library/jest-dom'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Edition, NetworkCopy, WorkHoldersResponse } from '@bookswap/shared'
import { useWorkHolders } from '../model/use-holders'
import { HoldersPanel } from './HoldersPanel'

jest.mock('@/app/lib/api', () => {
  const actual = jest.requireActual<typeof import('@/app/lib/api')>('@/app/lib/api')

  return { ...actual, apiRequest: jest.fn(), apiRequestWithRedirect: jest.fn() }
})

const { apiRequest, apiRequestWithRedirect } = jest.requireMock<{
  apiRequest: jest.Mock
  apiRequestWithRedirect: jest.Mock
}>('@/app/lib/api')

/**
 * «У друзів» on the work page (canvas «Work Page upd»): the page reads the holders once and hands them
 * in, as `Harness` does here; the panel draws one row per friend and runs the request in place.
 */

const friend = { id: 'f-1', displayName: 'Олена', handle: 'olena', avatarUrl: null }

function copyOf(id: string, over: Partial<NetworkCopy> = {}): NetworkCopy {
  return {
    id,
    editionId: 'e-1',
    translationId: null,
    status: 'AVAILABLE',
    expectedReturnAt: null,
    canRequest: true,
    ...over,
  }
}

const response: WorkHoldersResponse = {
  workId: 'w-1',
  groups: [
    {
      translationId: null,
      textKind: 'ORIGINAL',
      language: 'en',
      translator: null,
      owners: [{ owner: friend, relation: 'FRIEND', availableCopies: 1, copies: [copyOf('c-1')] }],
    },
    {
      translationId: 't-1',
      textKind: 'TRANSLATION',
      language: 'uk',
      translator: 'Ірина',
      owners: [
        {
          owner: { id: 'f-2', displayName: 'Тарас', handle: 'f-2', avatarUrl: null },
          relation: 'FRIEND',
          availableCopies: 0,
          copies: [
            copyOf('c-2', {
              status: 'LENT_OUT',
              canRequest: false,
              expectedReturnAt: '2026-11-01',
            }),
          ],
        },
      ],
    },
  ],
}

const EDITIONS: Edition[] = [
  {
    id: 'e-1',
    workId: 'w-1',
    translationId: null,
    textKind: 'ORIGINAL',
    publisher: 'Meridian Czernowitz',
    year: 2017,
    isbn13: null,
    pageCount: null,
    coverUrl: null,
    format: null,
    lang: 'en',
    translator: null,
    revision: 1,
  },
]

function Harness() {
  const { state, reload } = useWorkHolders('w-1')

  return <HoldersPanel holders={state} reload={reload} editions={EDITIONS} workTitle="Дюна" />
}

function rowOf(name: string): HTMLElement {
  return screen.getByRole('link', { name }).closest('li.work-friend') as HTMLElement
}

beforeEach(() => {
  jest.clearAllMocks()
  apiRequestWithRedirect.mockResolvedValue({ data: response, redirected: false })
  apiRequest.mockResolvedValue(undefined)
})

describe('HoldersPanel', () => {
  it('one row per friend: profile link, status, edition and how many friends have it', async () => {
    render(<Harness />)

    expect(await screen.findByRole('link', { name: 'Олена' })).toHaveAttribute('href', '/u/olena')
    expect(screen.getByRole('heading', { name: 'У друзів' })).toBeInTheDocument()
    expect(screen.getByText('Є в 2 друзів · вільна в 1')).toBeInTheDocument()

    expect(within(rowOf('Олена')).getByText('Вдома')).toBeInTheDocument()
    expect(within(rowOf('Олена')).getByText('Meridian Czernowitz, 2017')).toBeInTheDocument()
    expect(
      within(rowOf('Олена')).getByRole('button', { name: 'Попросити книжку: Олена' }),
    ).toBeEnabled()

    // A lent copy: the date it is expected back, and no request.
    expect(within(rowOf('Тарас')).getByText('Зайнята до 01.11.26')).toBeInTheDocument()
    expect(
      within(rowOf('Тарас')).getByRole('button', { name: 'Попросити книжку: Тарас' }),
    ).toBeDisabled()

    expect(apiRequestWithRedirect).toHaveBeenCalledWith(
      '/works/w-1/holders',
      expect.objectContaining({ schema: expect.anything() }),
    )
  })

  it('невідоме видання названо текстом групи; невідомий текст не видається за «оригінал»', async () => {
    apiRequestWithRedirect.mockResolvedValue({
      data: {
        workId: 'w-1',
        groups: [
          {
            translationId: null,
            textKind: 'UNKNOWN',
            language: null,
            translator: null,
            owners: [
              {
                owner: friend,
                relation: 'FRIEND',
                availableCopies: 1,
                copies: [copyOf('c-9', { editionId: 'e-404' })],
              },
            ],
          },
        ],
      },
      redirected: false,
    })
    render(<Harness />)

    expect(await screen.findByText('Оригінал чи переклад — невідомо')).toBeInTheDocument()
  })

  it('empty state points to inviting friends', async () => {
    apiRequestWithRedirect.mockResolvedValue({
      data: { workId: 'w-1', groups: [] },
      redirected: false,
    })
    render(<Harness />)

    expect(await screen.findByText('Поки немає в жодного друга')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Запросити друзів' })).toHaveAttribute(
      'href',
      '/friends',
    )
  })

  it('shows an error with retry', async () => {
    apiRequestWithRedirect.mockRejectedValueOnce(new Error('x'))
    render(<Harness />)

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Спробувати ще раз' }))
    expect(await screen.findByRole('link', { name: 'Олена' })).toBeInTheDocument()
  })

  it('requests a copy in place and refetches so canRequest can flip; the outcome outlives the refetch', async () => {
    apiRequest.mockResolvedValue({ loan: { id: 'loan-new' } })
    render(<Harness />)
    await userEvent.click(await screen.findByRole('button', { name: 'Попросити книжку: Олена' }))

    // jsdom has no `matchMedia`: the narrow layout, the phone's sheet over the panel, naming the work.
    const sheet = screen.getByRole('dialog', { name: 'Попросити книжку' })

    expect(sheet).toHaveAccessibleDescription('Дюна')
    expect(document.querySelector('form')).toBeNull()

    apiRequestWithRedirect.mockResolvedValue({
      data: {
        ...response,
        groups: [
          {
            ...response.groups[0],
            owners: [
              { ...response.groups[0]?.owners[0], copies: [copyOf('c-1', { canRequest: false })] },
            ],
          },
        ],
      },
      redirected: false,
    })
    await userEvent.click(within(sheet).getByRole('button', { name: 'Надіслати запит' }))

    await screen.findByRole('heading', { name: 'Запит надіслано' })
    expect(apiRequest).toHaveBeenCalledWith(
      '/loans',
      expect.objectContaining({ method: 'POST', body: { copyId: 'c-1' } }),
    )
    await waitFor(() => {
      expect(apiRequestWithRedirect).toHaveBeenCalledTimes(2)
    })
    expect(screen.getByRole('heading', { name: 'Запит надіслано' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Відкрити запит' })).toHaveAttribute(
      'href',
      '/loans?loanId=loan-new&role=borrower',
    )

    await userEvent.click(
      within(screen.getByRole('status')).getByRole('button', { name: 'Закрити' }),
    )

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    // The re-read list only says «cannot be asked for»; this row knows it was this request.
    expect(
      screen.queryByRole('button', { name: 'Попросити книжку: Олена' }),
    ).not.toBeInTheDocument()
    expect(within(rowOf('Олена')).getByText('Запит надіслано')).toBeInTheDocument()
    expect(within(rowOf('Олена')).getByText('Вдома')).toHaveFocus()
  })

  it('a friend’s copy at home that cannot be asked for says so beside the locked button', async () => {
    apiRequestWithRedirect.mockResolvedValue({
      data: {
        workId: 'w-1',
        groups: [
          {
            ...response.groups[0],
            owners: [
              { ...response.groups[0]?.owners[0], copies: [copyOf('c-1', { canRequest: false })] },
            ],
          },
        ],
      },
      redirected: false,
    })
    render(<Harness />)

    expect(await screen.findByText('Зараз попросити не можна')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Попросити книжку: Олена' })).toBeDisabled()
  })
})
