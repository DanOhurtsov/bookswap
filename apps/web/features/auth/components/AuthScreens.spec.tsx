/** @jest-environment jsdom */

import '@testing-library/jest-dom'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ApiRequestError } from '@/app/lib/api'
import { ForgotPasswordForm } from './ForgotPasswordForm'
import { PasswordField } from './PasswordField'
import { ResetPasswordForm } from './ResetPasswordForm'
import { VerifyEmail } from './VerifyEmail'

/**
 * Canvas «Auth Page upd»: what each recovery screen says is what actually happened — no account
 * existence leaked, no confirmation sent without a person, a rejected link named as rejected.
 */

jest.mock('@/app/lib/api', () => {
  const actual = jest.requireActual<typeof import('@/app/lib/api')>('@/app/lib/api')

  return { ...actual, apiRequest: jest.fn() }
})

let mockSearchParams = new URLSearchParams()

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), prefetch: jest.fn() }),
  useSearchParams: () => mockSearchParams,
}))

const { apiRequest: mockApiRequest } = jest.requireMock<{ apiRequest: jest.Mock }>('@/app/lib/api')

const PASSWORD = 'correct horse battery staple'
const REJECTED = 'Посилання недійсне або вже використане'

function rejectedLink(): ApiRequestError {
  return new ApiRequestError(400, { code: 'INVALID_TOKEN', message: REJECTED })
}

beforeEach(() => {
  jest.clearAllMocks()
  mockSearchParams = new URLSearchParams()
})

describe('PasswordField', () => {
  it('shows and hides the password without losing the value, the focus or the field', async () => {
    const user = userEvent.setup()

    render(<PasswordField id="password" label="Пароль" autoComplete="current-password" />)

    const field = screen.getByLabelText('Пароль')

    await user.type(field, PASSWORD)
    expect(field).toHaveAttribute('type', 'password')
    expect(field).toHaveAttribute('autocomplete', 'current-password')

    await user.click(screen.getByRole('button', { name: 'Показати пароль' }))

    const hide = screen.getByRole('button', { name: 'Сховати пароль' })

    expect(screen.getByLabelText('Пароль')).toBe(field)
    expect(field).toHaveAttribute('type', 'text')
    expect(field).toHaveValue(PASSWORD)
    expect(hide).toHaveFocus()
    expect(hide).toHaveAttribute('aria-controls', 'password')

    await user.keyboard('{Enter}')

    expect(field).toHaveAttribute('type', 'password')
    expect(screen.getByRole('button', { name: 'Показати пароль' })).toHaveFocus()
  })
})

describe('ForgotPasswordForm', () => {
  it('reports the request neutrally, moves focus to the result and can repeat it', async () => {
    mockApiRequest.mockResolvedValue({ accepted: true })
    const user = userEvent.setup()

    render(<ForgotPasswordForm />)

    await user.type(screen.getByLabelText('Електронна пошта'), 'reader@example.com')
    await user.click(screen.getByRole('button', { name: 'Надіслати посилання' }))

    const heading = await screen.findByRole('heading', { level: 1, name: 'Перевірте пошту' })

    expect(heading).toHaveFocus()
    expect(heading).toHaveAccessibleDescription(
      'Якщо акаунт з адресою reader@example.com існує, ми надіслали на неї посилання для нового пароля. Воно діє годину.',
    )

    await user.click(screen.getByRole('button', { name: 'Надіслати ще раз' }))

    expect(await screen.findByText('Запит надіслано ще раз.')).toBeInTheDocument()
    expect(mockApiRequest.mock.calls).toEqual([
      ['/auth/password-reset', expect.objectContaining({ body: { email: 'reader@example.com' } })],
      ['/auth/password-reset', expect.objectContaining({ body: { email: 'reader@example.com' } })],
    ])
    expect(screen.getByRole('link', { name: 'Повернутися до входу' })).toHaveAttribute(
      'href',
      '/login',
    )
  })

  it('keeps the form and what was typed when the request fails', async () => {
    mockApiRequest.mockRejectedValue(
      new ApiRequestError(429, { code: 'TOO_MANY_REQUESTS', message: 'Забагато спроб' }),
    )
    const user = userEvent.setup()

    render(<ForgotPasswordForm />)

    await user.type(screen.getByLabelText('Електронна пошта'), 'reader@example.com')
    await user.click(screen.getByRole('button', { name: 'Надіслати посилання' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Забагато спроб')
    expect(screen.getByLabelText('Електронна пошта')).toHaveValue('reader@example.com')
    expect(screen.queryByRole('heading', { name: 'Перевірте пошту' })).not.toBeInTheDocument()
  })
})

describe('ResetPasswordForm', () => {
  it('without a token offers a new letter instead of a form', () => {
    render(<ResetPasswordForm />)

    expect(screen.getByRole('heading', { level: 1, name: 'Посилання неповне' })).toHaveFocus()
    expect(screen.getByRole('link', { name: 'Замовити новий лист' })).toHaveAttribute(
      'href',
      '/forgot-password',
    )
    expect(screen.queryByLabelText('Новий пароль')).not.toBeInTheDocument()
  })

  it('ties a mismatch to the repeat field and sends nothing', async () => {
    mockSearchParams = new URLSearchParams({ token: 'reset-token' })
    const user = userEvent.setup()

    render(<ResetPasswordForm />)

    await user.type(screen.getByLabelText('Новий пароль'), PASSWORD)
    await user.type(screen.getByLabelText('Повторіть пароль'), `${PASSWORD}!`)
    await user.click(screen.getByRole('button', { name: 'Зберегти пароль' }))

    const repeat = screen.getByLabelText('Повторіть пароль')

    expect(repeat).toHaveAttribute('aria-invalid', 'true')
    expect(repeat).toHaveAccessibleDescription('Паролі не збігаються')
    expect(mockApiRequest).not.toHaveBeenCalled()
  })

  it('sends only the token and the password, then says the sessions are gone', async () => {
    mockSearchParams = new URLSearchParams({ token: 'reset-token' })
    mockApiRequest.mockResolvedValue(undefined)
    const user = userEvent.setup()

    render(<ResetPasswordForm />)

    await user.type(screen.getByLabelText('Новий пароль'), PASSWORD)
    await user.type(screen.getByLabelText('Повторіть пароль'), PASSWORD)
    await user.click(screen.getByRole('button', { name: 'Зберегти пароль' }))

    const heading = await screen.findByRole('heading', { level: 1, name: 'Пароль змінено' })

    expect(heading).toHaveFocus()
    expect(heading).toHaveAccessibleDescription(
      'Усі попередні сесії завершено — увійдіть з новим паролем.',
    )
    expect(screen.getByRole('link', { name: 'Увійти' })).toHaveAttribute('href', '/login')
    expect(mockApiRequest).toHaveBeenCalledWith('/auth/password-reset/confirm', {
      method: 'POST',
      body: { token: 'reset-token', password: PASSWORD },
    })
  })

  it('shows a rejected link as the server put it and offers a new letter', async () => {
    mockSearchParams = new URLSearchParams({ token: 'used-token' })
    mockApiRequest.mockRejectedValue(rejectedLink())
    const user = userEvent.setup()

    render(<ResetPasswordForm />)

    await user.type(screen.getByLabelText('Новий пароль'), PASSWORD)
    await user.type(screen.getByLabelText('Повторіть пароль'), PASSWORD)
    await user.click(screen.getByRole('button', { name: 'Зберегти пароль' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(REJECTED)
    expect(screen.getByRole('link', { name: 'Замовити новий лист' })).toHaveAttribute(
      'href',
      '/forgot-password',
    )
    expect(screen.getByLabelText('Новий пароль')).toHaveValue(PASSWORD)
  })
})

describe('VerifyEmail', () => {
  it('sends nothing until the person presses the button', async () => {
    mockSearchParams = new URLSearchParams({ token: 'verify-token' })
    mockApiRequest.mockResolvedValue({ user: { email: 'reader@example.com' } })
    const user = userEvent.setup()

    render(<VerifyEmail />)

    expect(mockApiRequest).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Підтвердити адресу' }))

    const heading = await screen.findByRole('heading', { level: 1, name: 'Пошту підтверджено' })

    expect(heading).toHaveFocus()
    expect(heading).toHaveAccessibleDescription('Адресу reader@example.com підтверджено.')
    expect(mockApiRequest).toHaveBeenCalledTimes(1)
  })

  it('names a rejected link as rejected, without guessing why', async () => {
    mockSearchParams = new URLSearchParams({ token: 'used-token' })
    mockApiRequest.mockRejectedValue(rejectedLink())
    const user = userEvent.setup()

    render(<VerifyEmail />)

    await user.click(screen.getByRole('button', { name: 'Підтвердити адресу' }))

    const heading = await screen.findByRole('heading', {
      level: 1,
      name: 'Не вдалося підтвердити пошту',
    })

    expect(heading).toHaveAccessibleDescription(`${REJECTED}. Новий лист можна замовити в профілі.`)
    expect(screen.queryByRole('button', { name: 'Підтвердити адресу' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'До профілю' })).toHaveAttribute('href', '/profile')
  })

  it('keeps the button for a retry after any other failure', async () => {
    mockSearchParams = new URLSearchParams({ token: 'verify-token' })
    mockApiRequest.mockRejectedValueOnce(new Error('Failed to fetch'))
    const user = userEvent.setup()

    render(<VerifyEmail />)

    await user.click(screen.getByRole('button', { name: 'Підтвердити адресу' }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Підтвердити адресу' })).toBeEnabled()
    })
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })

  it('without a token points to the profile for a new letter', () => {
    render(<VerifyEmail />)

    expect(screen.getByRole('heading', { level: 1, name: 'Посилання неповне' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'До профілю' })).toHaveAttribute('href', '/profile')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
