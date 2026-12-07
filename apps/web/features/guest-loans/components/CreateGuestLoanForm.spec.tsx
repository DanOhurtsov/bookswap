/** @jest-environment jsdom */

import '@testing-library/jest-dom'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ApiRequestError } from '@/app/lib/api'
import { chooseOption } from '@/components/Form/test-choose-option'
import { CreateGuestLoanForm } from './CreateGuestLoanForm'

jest.mock('@/app/lib/api', () => {
  const actual = jest.requireActual<typeof import('@/app/lib/api')>('@/app/lib/api')

  return { ...actual, apiRequest: jest.fn() }
})

const { apiRequest: mockApiRequest } = jest.requireMock<{ apiRequest: jest.Mock }>('@/app/lib/api')

const CONTACT = {
  id: 'contact-1',
  alias: 'Синтетичний Гість',
  ownerInformedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
}

function mockContacts(contacts: unknown[]) {
  mockApiRequest.mockImplementation((path: string) => {
    if (path === '/me/external-borrowers') return Promise.resolve({ contacts })

    return Promise.reject(new Error(`unexpected ${path}`))
  })
}

beforeEach(() => {
  mockApiRequest.mockReset()
})

/** Text inside a decorative, `aria-hidden` part (the drawn cover) — not what the form says. */
const VISUAL_ONLY = '[aria-hidden="true"], [aria-hidden="true"] *'

const BOOK = {
  coverId: 'edition-1',
  coverUrl: null,
  title: 'Синтетична книжка',
  authors: 'Тестовий Автор',
}

function setup() {
  const onCreated = jest.fn().mockResolvedValue(undefined)
  const onCancel = jest.fn()

  render(
    <CreateGuestLoanForm copyId="copy-1" book={BOOK} onCreated={onCreated} onCancel={onCancel} />,
  )

  return { onCreated, onCancel }
}

describe('CreateGuestLoanForm (Stage 10, 10f.3)', () => {
  it('loading: поки контакти вантажаться, показує статус', () => {
    mockApiRequest.mockReturnValue(new Promise(() => undefined))
    setup()

    expect(screen.getByText('Завантажую контакти…')).toBeInTheDocument()
  })

  it('error: помилка завантаження контактів і можливість скасувати', async () => {
    mockApiRequest.mockRejectedValue(
      new ApiRequestError(500, { code: 'INTERNAL_ERROR', message: 'Збій сервера' }),
    )

    const { onCancel } = setup()

    expect(await screen.findByText(/Збій/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Скасувати' }))

    expect(onCancel).toHaveBeenCalled()
  })

  it('empty: без контактів пояснює, що позичити гостю можна лише за наявним контактом', async () => {
    mockContacts([])
    setup()

    expect(await screen.findByText(/лише за наявним контактом/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'додайте контакт' })).toHaveAttribute(
      'href',
      '/contacts',
    )
    expect(
      screen.queryByRole('button', { name: 'Записати гостьову позику' }),
    ).not.toBeInTheDocument()
  })

  it('показує банер про синтетичні дані й попередження про відсутність підтвердження гостя', async () => {
    mockContacts([CONTACT])
    setup()

    expect(await screen.findByText(/Лише синтетичні тестові дані/)).toBeInTheDocument()
    expect(screen.getByText(/зі слів власника/)).toBeInTheDocument()
    expect(screen.getByLabelText('Коли віддали')).toHaveAttribute(
      'max',
      new Date().toISOString().slice(0, 10),
    )
  })

  it('показує вже вибрану книжку примірника: назву й автора, без вибору іншої', async () => {
    mockContacts([CONTACT])
    setup()

    const book = await screen.findByRole('group', { name: 'Книжка' })

    // The drawn cover repeats the title, hidden from assistive tech: only the card's text counts.
    expect(within(book).getByText('Синтетична книжка', { ignore: VISUAL_ONLY })).toBeVisible()
    expect(within(book).getByText('Тестовий Автор', { ignore: VISUAL_ONLY })).toBeVisible()
    expect(within(book).queryByRole('radio')).not.toBeInTheDocument()
    expect(within(book).queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('поля форми: контакт за пошуком, фактична дата передачі й необов’язкова дата повернення', async () => {
    mockContacts([CONTACT])
    setup()

    expect(await screen.findByRole('combobox', { name: 'Кому віддали' })).toBeInTheDocument()
    expect(screen.getByLabelText('Коли віддали')).toHaveAttribute('type', 'date')
    expect(screen.getByLabelText('Повернути до')).toHaveAttribute('type', 'date')
    expect(screen.getByText('Фактична дата передачі, не в майбутньому.')).toBeInTheDocument()
    expect(screen.getByText('Необов’язково. Не раніше дати передачі.')).toBeInTheDocument()
  })

  it('основна дія — запит підтвердження гостя; запис зі слів власника другорядний', async () => {
    mockContacts([CONTACT])
    setup()

    await screen.findByRole('combobox', { name: 'Кому віддали' })

    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Записати й попросити підтвердження гостя',
      'Записати гостьову позику',
      'Скасувати',
    ])
  })

  it('контакти з однаковим alias розрізняються за id: у запит іде id обраного', async () => {
    mockApiRequest.mockImplementation((path: string, options?: { method?: string }) => {
      if (path === '/me/external-borrowers') {
        return Promise.resolve({
          contacts: [CONTACT, { ...CONTACT, id: 'contact-2' }],
        })
      }
      if (path === '/loans/guest' && options?.method === 'POST') {
        return Promise.resolve({ loan: { id: 'loan-1' } })
      }

      return Promise.reject(new Error(`unexpected ${path}`))
    })

    setup()

    await userEvent.click(await screen.findByRole('combobox', { name: 'Кому віддали' }))

    const options = await screen.findAllByRole('option', { name: 'Синтетичний Гість' })

    expect(options).toHaveLength(2)

    await userEvent.click(options[1] as HTMLElement)
    await userEvent.type(screen.getByLabelText('Коли віддали'), '2026-09-01')
    await userEvent.click(screen.getByRole('button', { name: 'Записати гостьову позику' }))

    await waitFor(() => {
      expect(mockApiRequest).toHaveBeenCalledWith(
        '/loans/guest',
        expect.objectContaining({
          body: expect.objectContaining({ externalBorrowerId: 'contact-2' }) as unknown,
        }),
      )
    })
  })

  it('валідація: без контакту й дати запит не надсилається', async () => {
    mockContacts([CONTACT])
    setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Записати гостьову позику' }))

    expect(mockApiRequest).not.toHaveBeenCalledWith('/loans/guest', expect.anything())
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0)
  })

  it('success: POST /loans/guest з обраним контактом і датами, потім onCreated', async () => {
    mockApiRequest.mockImplementation((path: string, options?: { method?: string }) => {
      if (path === '/me/external-borrowers') return Promise.resolve({ contacts: [CONTACT] })
      if (path === '/loans/guest' && options?.method === 'POST') {
        return Promise.resolve({ loan: { id: 'loan-1' } })
      }

      return Promise.reject(new Error(`unexpected ${path}`))
    })

    const { onCreated } = setup()

    await chooseOption(userEvent, 'Кому віддали', 'Синтетичний Гість')
    await userEvent.type(screen.getByLabelText('Коли віддали'), '2026-09-01')
    await userEvent.type(screen.getByLabelText('Повернути до'), '2026-10-01')
    await userEvent.click(screen.getByRole('button', { name: 'Записати гостьову позику' }))

    await waitFor(() => {
      expect(mockApiRequest).toHaveBeenCalledWith(
        '/loans/guest',
        expect.objectContaining({
          method: 'POST',
          body: {
            copyId: 'copy-1',
            externalBorrowerId: 'contact-1',
            handedAt: '2026-09-01',
            dueAt: '2026-10-01',
          },
        }),
      )
    })
    await waitFor(() => {
      expect(onCreated).toHaveBeenCalled()
    })
  })

  it('error: відмова API показується, форма лишається для повтору (захист від повторного submit знімається)', async () => {
    mockApiRequest.mockImplementation((path: string) => {
      if (path === '/me/external-borrowers') return Promise.resolve({ contacts: [CONTACT] })

      return Promise.reject(
        new ApiRequestError(409, {
          code: 'LOAN_COPY_UNAVAILABLE',
          message: 'Примірник не вільний',
        }),
      )
    })

    const { onCreated } = setup()

    await chooseOption(userEvent, 'Кому віддали', 'Синтетичний Гість')
    await userEvent.type(screen.getByLabelText('Коли віддали'), '2026-09-01')
    await userEvent.click(screen.getByRole('button', { name: 'Записати гостьову позику' }))

    expect(await screen.findByText('Примірник не вільний')).toBeInTheDocument()
    expect(onCreated).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Записати гостьову позику' })).toBeEnabled()
  })

  it('cancel викликає onCancel', async () => {
    mockContacts([CONTACT])
    const { onCancel } = setup()

    await userEvent.click(await screen.findByRole('button', { name: 'Скасувати' }))

    expect(onCancel).toHaveBeenCalled()
  })

  it('приватність: жоден запит контактів не несе alias у тілі створення (лише id)', async () => {
    mockContacts([CONTACT])
    setup()

    await chooseOption(userEvent, 'Кому віддали', 'Синтетичний Гість')
    await userEvent.type(screen.getByLabelText('Коли віддали'), '2026-09-01')
    await userEvent.click(screen.getByRole('button', { name: 'Записати гостьову позику' }))

    await waitFor(() => {
      const createCall = mockApiRequest.mock.calls.find(([path]) => path === '/loans/guest')

      expect(createCall).toBeDefined()
      expect(JSON.stringify(createCall?.[1]?.body ?? {})).not.toContain('alias')
    })
  })

  describe('10i.3: другий шлях — запит підтвердження гостя', () => {
    const fill = async () => {
      await chooseOption(userEvent, 'Кому віддали', 'Синтетичний Гість')
      await userEvent.type(screen.getByLabelText('Коли віддали'), '2026-09-01')
    }

    it('обидва шляхи видно: ручний запис (зі слів власника) і запит підтвердження', async () => {
      mockContacts([CONTACT])
      setup()

      expect(
        await screen.findByRole('button', { name: 'Записати гостьову позику' }),
      ).toBeInTheDocument()
      expect(
        screen.getByRole('button', { name: 'Записати й попросити підтвердження гостя' }),
      ).toBeInTheDocument()
      expect(screen.getByText(/зі слів власника/)).toBeInTheDocument()
      expect(screen.getByText(/отримання не вважається підтвердженим/)).toBeInTheDocument()
    })

    it('POST /guest-loan-confirmations з тими самими полями; onCreated не викликається, поки власник не закриє; веде до видачі посилання', async () => {
      mockApiRequest.mockImplementation((path: string, options?: { method?: string }) => {
        if (path === '/me/external-borrowers') return Promise.resolve({ contacts: [CONTACT] })
        if (path === '/guest-loan-confirmations' && options?.method === 'POST') {
          return Promise.resolve({ confirmation: { id: 'conf-new' } })
        }

        return Promise.reject(new Error(`unexpected ${path}`))
      })

      const { onCreated } = setup()

      await fill()
      await userEvent.click(
        screen.getByRole('button', { name: 'Записати й попросити підтвердження гостя' }),
      )

      expect(await screen.findByText(/Запит підтвердження створено/)).toBeInTheDocument()
      expect(mockApiRequest).toHaveBeenCalledWith(
        '/guest-loan-confirmations',
        expect.objectContaining({
          method: 'POST',
          body: { copyId: 'copy-1', externalBorrowerId: 'contact-1', handedAt: '2026-09-01' },
        }),
      )
      // Ручного запису 10f.3 не було.
      expect(mockApiRequest).not.toHaveBeenCalledWith('/loans/guest', expect.anything())
      expect(screen.getByText(/ще не підтверджене/)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Видати посилання гостю' })).toHaveAttribute(
        'href',
        '/loans/guest?confirmationId=conf-new',
      )
      expect(onCreated).not.toHaveBeenCalled()

      await userEvent.click(screen.getByRole('button', { name: 'Закрити' }))

      expect(onCreated).toHaveBeenCalled()
    })

    it('валідація спільна: без контакту й дати запит підтвердження не надсилається', async () => {
      mockContacts([CONTACT])
      setup()

      await userEvent.click(
        await screen.findByRole('button', { name: 'Записати й попросити підтвердження гостя' }),
      )

      expect(mockApiRequest).not.toHaveBeenCalledWith(
        '/guest-loan-confirmations',
        expect.anything(),
      )
    })

    it('відмова API на запиті підтвердження показується, форма лишається', async () => {
      mockApiRequest.mockImplementation((path: string) => {
        if (path === '/me/external-borrowers') return Promise.resolve({ contacts: [CONTACT] })

        return Promise.reject(
          new ApiRequestError(409, {
            code: 'LOAN_COPY_UNAVAILABLE',
            message: 'Примірник не вільний',
          }),
        )
      })

      const { onCreated } = setup()

      await fill()
      await userEvent.click(
        screen.getByRole('button', { name: 'Записати й попросити підтвердження гостя' }),
      )

      expect(await screen.findByText('Примірник не вільний')).toBeInTheDocument()
      expect(onCreated).not.toHaveBeenCalled()
      expect(screen.getByRole('button', { name: 'Записати гостьову позику' })).toBeEnabled()
    })
  })
})
