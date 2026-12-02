'use client'

import { useState, type FormEvent } from 'react'
import { acceptedResponseSchema, requestPasswordResetRequestSchema } from '@bookswap/shared'
import { ApiRequestError, apiRequest, describeError } from '@/app/lib/api'
import { validate, type FieldErrors } from '@/app/lib/validation'
import { TextField } from '@/components/Form/FormFields'
import { FormStatus } from '@/components/Form/FormStatus'
import { AuthHeader, AuthResult, AuthSpinner, AuthSubmit, BackToLogin } from './AuthParts'

/** The same request for the form and for «Надіслати ще раз»: the answer never says more than 202. */
async function requestReset(email: string): Promise<void> {
  await apiRequest('/auth/password-reset', {
    method: 'POST',
    body: { email },
    schema: acceptedResponseSchema,
  })
}

function asFailure(error: unknown): unknown {
  return error instanceof ApiRequestError ? error : new Error(describeError(error))
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [failure, setFailure] = useState<unknown>()
  const [sentTo, setSentTo] = useState<string>()
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    setFailure(undefined)

    const result = validate(requestPasswordResetRequestSchema, { email })

    if (!result.ok) {
      setErrors(result.errors)
      return
    }

    setErrors({})
    setPending(true)

    try {
      await requestReset(result.data.email)
      setSentTo(result.data.email)
    } catch (error) {
      setFailure(asFailure(error))
    } finally {
      setPending(false)
    }
  }

  if (sentTo !== undefined) return <ResetRequested email={sentTo} />

  return (
    <>
      <AuthHeader
        title="Відновлення пароля"
        lead="Вкажіть пошту, з якою реєструвалися. Надішлемо посилання для нового пароля."
      />

      <FormStatus error={failure} />

      <form className="auth-form" onSubmit={(event) => void submit(event)} noValidate>
        <fieldset className="auth-form__fields" disabled={pending}>
          <TextField
            id="email"
            label="Електронна пошта"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="name@mail.com"
            required
            value={email}
            error={errors.email}
            onChange={(event) => {
              setEmail(event.target.value)
            }}
          />
        </fieldset>

        <AuthSubmit pending={pending} label="Надіслати посилання" pendingLabel="Надсилаємо…" />
      </form>

      <p className="auth-switch">
        <BackToLogin />
      </p>
    </>
  )
}

type RepeatState =
  { kind: 'idle' } | { kind: 'pending' } | { kind: 'done' } | { kind: 'failed'; error: unknown }

/**
 * The wording never says whether the account exists: the server does not tell (§6.1), and the page
 * must not make it up — neither on the first request nor on a repeated one.
 */
function ResetRequested({ email }: { email: string }) {
  const [repeat, setRepeat] = useState<RepeatState>({ kind: 'idle' })

  async function sendAgain(): Promise<void> {
    setRepeat({ kind: 'pending' })

    try {
      await requestReset(email)
      setRepeat({ kind: 'done' })
    } catch (error) {
      setRepeat({ kind: 'failed', error: asFailure(error) })
    }
  }

  return (
    <AuthResult
      tone="mail"
      title="Перевірте пошту"
      text={`Якщо акаунт з адресою ${email} існує, ми надіслали на неї посилання для нового пароля. Воно діє годину.`}
    >
      <p className="auth-result__note">
        Лист не прийшов? Перевірте «Спам» або надішліть запит ще раз.
      </p>
      <button
        type="button"
        className="auth-button auth-button--secondary"
        disabled={repeat.kind === 'pending'}
        onClick={() => void sendAgain()}
      >
        {repeat.kind === 'pending' && <AuthSpinner />}
        Надіслати ще раз
      </button>
      <div className="auth-result__status" role="status">
        {repeat.kind === 'pending' && <span className="sr-only">Надсилаємо…</span>}
        {repeat.kind === 'done' && 'Запит надіслано ще раз.'}
      </div>
      {repeat.kind === 'failed' && <FormStatus error={repeat.error} />}
      <BackToLogin />
    </AuthResult>
  )
}
