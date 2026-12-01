'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import {
  EMAIL_DOMAIN_BLOCKED_MESSAGE,
  PASSWORD_LIMITS,
  isRegistrationEmailDomainBlocked,
  registerRequestSchema,
  sessionResponseSchema,
} from '@bookswap/shared'
import { ApiRequestError, apiRequest, describeError } from '@/app/lib/api'
import { returnToQuery, safeReturnTo } from '@/app/lib/return-to'
import { useSession } from '@/app/lib/use-session'
import { validate, type FieldErrors } from '@/app/lib/validation'
import { TextField } from '@/components/Form/FormFields'
import { FormStatus } from '@/components/Form/FormStatus'
import { AuthHeader, AuthSubmit } from './AuthParts'
import { PasswordField } from './PasswordField'

export function RegisterForm() {
  const router = useRouter()
  const returnTo = useSearchParams().get('returnTo')
  const session = useSession()
  const [fields, setFields] = useState({ displayName: '', email: '', password: '' })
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

    // The domain policy runs before the schema: `z.email()` rejects Cyrillic TLDs
    // and their Punycode as malformed, and a blocked address must get the agreed
    // refusal, not a format error. Other fields are still validated alongside.
    const emailBlocked = isRegistrationEmailDomainBlocked(fields.email)
    const result = validate(registerRequestSchema, fields)

    if (emailBlocked || !result.ok) {
      setErrors({
        ...(result.ok ? {} : result.errors),
        ...(emailBlocked ? { email: EMAIL_DOMAIN_BLOCKED_MESSAGE } : {}),
      })
      return
    }

    setErrors({})
    setPending(true)

    try {
      const { user, features } = await apiRequest('/auth/register', {
        method: 'POST',
        body: result.data,
        schema: sessionResponseSchema,
      })

      // Shared session (§8e-3 follow-up) — same reasoning as LoginForm:
      // every other mounted consumer (`NavBar` included) sees the new
      // identity through the same context, without a fetch of its own.
      session.setUser(user, features)
    } catch (error) {
      // A taken or blocked address is an error of the email field, not of the whole
      // form. The server check stands on its own: the precheck above is only a hint.
      if (
        error instanceof ApiRequestError &&
        (error.code === 'EMAIL_TAKEN' || error.code === 'EMAIL_DOMAIN_BLOCKED')
      ) {
        setErrors({ email: error.message })
      } else {
        setFailure(error instanceof ApiRequestError ? error : new Error(describeError(error)))
      }
    } finally {
      setPending(false)
    }
  }

  // Not the form: an authenticated visitor is already being redirected away.
  if (authenticated) return null

  return (
    <>
      <AuthHeader
        title="Реєстрація"
        lead="Створіть акаунт, додайте свої книжки й обмінюйтеся ними з друзями."
      />

      <FormStatus error={failure} />

      <form className="auth-form" onSubmit={(event) => void submit(event)} noValidate>
        <fieldset className="auth-form__fields" disabled={pending}>
          <TextField
            id="displayName"
            label="Імʼя та прізвище"
            name="displayName"
            autoComplete="name"
            placeholder="Наприклад, Олена Гнатюк"
            required
            value={fields.displayName}
            error={errors.displayName}
            onChange={(event) => {
              setFields({ ...fields, displayName: event.target.value })
            }}
          />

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

          <PasswordField
            id="password"
            label="Пароль"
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
        </fieldset>

        <AuthSubmit pending={pending} label="Створити акаунт" pendingLabel="Створюємо акаунт…" />
      </form>

      <p className="auth-switch">
        Вже є акаунт?{' '}
        <Link href={`/login${returnToQuery(returnTo)}`} className="auth-link">
          Увійти
        </Link>
      </p>
    </>
  )
}
