'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import { loginRequestSchema, sessionResponseSchema } from '@bookswap/shared'
import { ApiRequestError, apiRequest, describeError } from '@/app/lib/api'
import { returnToQuery, safeReturnTo } from '@/app/lib/return-to'
import { useSession } from '@/app/lib/use-session'
import { validate, type FieldErrors } from '@/app/lib/validation'
import { TextField } from '@/components/Form/FormFields'
import { FormStatus } from '@/components/Form/FormStatus'
import { AuthHeader, AuthSubmit } from './AuthParts'
import { PasswordField } from './PasswordField'

export function LoginForm() {
  const router = useRouter()
  const returnTo = useSearchParams().get('returnTo')
  const session = useSession()
  const [fields, setFields] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [failure, setFailure] = useState<unknown>()
  const [pending, setPending] = useState(false)
  const authenticated = session.state.status === 'authenticated'

  // The only navigation away from this page (BS-146): someone already signed in has no business
  // here, and right after a successful submit `setUser` makes them exactly that. `submit` itself does
  // not navigate: a second navigation would race this one — the target was fetched twice, and which
  // of the two Next finished last decided whether this page stayed in the history.
  useEffect(() => {
    if (authenticated) router.replace(safeReturnTo(returnTo))
  }, [authenticated, returnTo, router])

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    setFailure(undefined)

    const result = validate(loginRequestSchema, fields)

    if (!result.ok) {
      setErrors(result.errors)
      return
    }

    setErrors({})
    setPending(true)

    try {
      const { user, features } = await apiRequest('/auth/login', {
        method: 'POST',
        body: result.data,
        schema: sessionResponseSchema,
      })

      // The shared session (§8e-3 follow-up) — not just this page's own
      // state: `NavBar` and every other mounted consumer must see the new
      // identity too, without waiting for a fetch of their own.
      session.setUser(user, features)
    } catch (error) {
      // INVALID_CREDENTIALS is an error of the form, not of a field: the server deliberately does
      // not say what is wrong, and marking the email would be a guess.
      setFailure(error instanceof ApiRequestError ? error : new Error(describeError(error)))
    } finally {
      setPending(false)
    }
  }

  // Not the form: an authenticated visitor is already being redirected away.
  if (authenticated) return null

  return (
    <>
      <AuthHeader
        title="Вхід"
        lead="Раді бачити знову! Увійдіть, щоб побачити свою полицю й запити друзів."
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
            value={fields.email}
            error={errors.email}
            onChange={(event) => {
              setFields({ ...fields, email: event.target.value })
            }}
          />

          {/* After the field in the DOM, so Tab goes password → «Забули пароль?»; the CSS lifts it
              onto the label's row. */}
          <div className="auth-form__password">
            <PasswordField
              id="password"
              label="Пароль"
              name="password"
              autoComplete="current-password"
              required
              value={fields.password}
              error={errors.password}
              onChange={(event) => {
                setFields({ ...fields, password: event.target.value })
              }}
            />
            <Link href="/forgot-password" className="auth-link auth-form__forgot">
              Забули пароль?
            </Link>
          </div>
        </fieldset>

        <AuthSubmit pending={pending} label="Увійти" pendingLabel="Входимо…" />
      </form>

      <p className="auth-switch">
        Ще немає акаунта?{' '}
        <Link href={`/register${returnToQuery(returnTo)}`} className="auth-link">
          Зареєструватися
        </Link>
      </p>
    </>
  )
}
