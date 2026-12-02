'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import {
  API_ERROR_CODES,
  PASSWORD_LIMITS,
  confirmPasswordResetRequestSchema,
} from '@bookswap/shared'
import { ApiRequestError, apiRequest, describeError } from '@/app/lib/api'
import { validate, type FieldErrors } from '@/app/lib/validation'
import { FormStatus } from '@/components/Form/FormStatus'
import { AuthHeader, AuthResult, AuthSubmit, BackToLogin } from './AuthParts'
import { PasswordField } from './PasswordField'

const MISMATCH = 'Паролі не збігаються'

export function ResetPasswordForm() {
  const token = useSearchParams().get('token') ?? ''

  // The empty state: the page was opened without the link from the letter.
  if (token === '') {
    return (
      <AuthResult
        tone="error"
        title="Посилання неповне"
        text="У посиланні немає токена. Замовте новий лист для відновлення пароля."
      >
        <Link href="/forgot-password" className="auth-button auth-button--primary">
          Замовити новий лист
        </Link>
        <BackToLogin />
      </AuthResult>
    )
  }

  return <NewPasswordForm token={token} />
}

function NewPasswordForm({ token }: { token: string }) {
  const router = useRouter()
  const [fields, setFields] = useState({ password: '', confirmation: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [failure, setFailure] = useState<unknown>()
  const [pending, setPending] = useState(false)
  const [done, setDone] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    setFailure(undefined)

    const result = validate(confirmPasswordResetRequestSchema, { token, password: fields.password })
    // The repeat exists only on this page: it guards against a typo the person cannot see, it is
    // not a password rule, and it never reaches the server.
    const mismatch = fields.confirmation !== fields.password

    if (!result.ok || mismatch) {
      setErrors({
        ...(result.ok ? {} : result.errors),
        ...(mismatch ? { confirmation: MISMATCH } : {}),
      })
      return
    }

    setErrors({})
    setPending(true)

    try {
      await apiRequest('/auth/password-reset/confirm', { method: 'POST', body: result.data })

      setDone(true)
      router.prefetch('/login')
    } catch (error) {
      setFailure(error instanceof ApiRequestError ? error : new Error(describeError(error)))
    } finally {
      setPending(false)
    }
  }

  if (done) {
    return (
      <AuthResult
        tone="done"
        title="Пароль змінено"
        text="Усі попередні сесії завершено — увійдіть з новим паролем."
      >
        <Link href="/login" className="auth-button auth-button--primary">
          Увійти
        </Link>
      </AuthResult>
    )
  }

  const linkRejected =
    failure instanceof ApiRequestError && failure.code === API_ERROR_CODES.INVALID_TOKEN

  return (
    <>
      <AuthHeader title="Новий пароль" lead="Придумайте новий пароль для свого акаунта." />

      <FormStatus error={failure} />

      <form className="auth-form" onSubmit={(event) => void submit(event)} noValidate>
        <fieldset className="auth-form__fields" disabled={pending}>
          <PasswordField
            id="password"
            label="Новий пароль"
            name="password"
            autoComplete="new-password"
            required
            hint={`Щонайменше ${String(PASSWORD_LIMITS.min)} символів. Краще — фраза з кількох слів.`}
            value={fields.password}
            error={errors.password}
            onChange={(event) => {
              setFields({ ...fields, password: event.target.value })
            }}
          />

          <PasswordField
            id="confirmation"
            label="Повторіть пароль"
            name="confirmation"
            autoComplete="new-password"
            required
            value={fields.confirmation}
            error={errors.confirmation}
            onChange={(event) => {
              setFields({ ...fields, confirmation: event.target.value })
            }}
          />
        </fieldset>

        <AuthSubmit pending={pending} label="Зберегти пароль" pendingLabel="Зберігаємо…" />
      </form>

      <p className="auth-switch">
        {linkRejected && (
          <Link href="/forgot-password" className="auth-link">
            Замовити новий лист
          </Link>
        )}
        <BackToLogin />
      </p>
    </>
  )
}
