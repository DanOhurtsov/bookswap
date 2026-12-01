'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { API_ERROR_CODES, sessionResponseSchema } from '@bookswap/shared'
import { ApiRequestError, apiRequest, describeError } from '@/app/lib/api'
import { FormStatus } from '@/components/Form/FormStatus'
import { AuthResult, AuthSubmit } from './AuthParts'

type State =
  | { kind: 'ready' }
  | { kind: 'confirming' }
  | { kind: 'confirmed'; email: string }
  | { kind: 'failed'; error: unknown }

/** A new letter is ordered from the profile: that request needs a session this page may not have. */
function ProfileLink() {
  return (
    <Link href="/profile" className="auth-button auth-button--primary">
      До профілю
    </Link>
  )
}

/**
 * Confirmation is started by a PERSON pressing the button, not by an effect on mount.
 *
 * The token is single-use, and GET links from a letter are opened not only by people: mail
 * security scanners, antiviruses and prefetchers follow them on their own. An automatic POST on
 * mount would burn the token before the person ever saw the page — and they would get «link
 * already used» on a perfectly fresh letter.
 *
 * The second reason is smaller but immediate: in dev React mounts the component twice, so an effect
 * would send two requests, and the second would reliably show an error over a successful one.
 */
export function VerifyEmail() {
  const token = useSearchParams().get('token') ?? ''
  const [state, setState] = useState<State>({ kind: 'ready' })

  if (token === '') {
    return (
      <AuthResult
        key="missing"
        tone="error"
        title="Посилання неповне"
        text="У посиланні немає токена. Увійдіть і замовте новий лист у профілі."
      >
        <ProfileLink />
      </AuthResult>
    )
  }

  if (state.kind === 'confirmed') {
    return (
      <AuthResult
        key="confirmed"
        tone="done"
        title="Пошту підтверджено"
        text={`Адресу ${state.email} підтверджено.`}
      >
        <ProfileLink />
      </AuthResult>
    )
  }

  // Expired, already used and unknown tokens are one answer from the server; the page does not
  // pretend to know which of them it was.
  if (
    state.kind === 'failed' &&
    state.error instanceof ApiRequestError &&
    state.error.code === API_ERROR_CODES.INVALID_TOKEN
  ) {
    return (
      <AuthResult
        key="rejected"
        tone="error"
        title="Не вдалося підтвердити пошту"
        text={`${state.error.message}. Новий лист можна замовити в профілі.`}
      >
        <ProfileLink />
      </AuthResult>
    )
  }

  async function confirm(): Promise<void> {
    setState({ kind: 'confirming' })

    try {
      const { user } = await apiRequest('/auth/email-verification/confirm', {
        method: 'POST',
        body: { token },
        schema: sessionResponseSchema,
      })

      setState({ kind: 'confirmed', email: user.email })
    } catch (error) {
      setState({
        kind: 'failed',
        error: error instanceof ApiRequestError ? error : new Error(describeError(error)),
      })
    }
  }

  // Any other failure (network, throttling) leaves the token unspent: the same button retries.
  // Each outcome is its own `key`, so it mounts afresh and moves focus to its heading.
  return (
    <AuthResult
      key="confirm"
      tone="mail"
      title="Підтвердження пошти"
      text="Натисніть кнопку, щоб підтвердити адресу. Посилання одноразове й діє добу."
    >
      {state.kind === 'failed' && <FormStatus error={state.error} />}
      <form
        className="auth-form"
        onSubmit={(event) => {
          event.preventDefault()
          void confirm()
        }}
      >
        <AuthSubmit
          pending={state.kind === 'confirming'}
          label="Підтвердити адресу"
          pendingLabel="Підтверджуємо пошту…"
        />
      </form>
    </AuthResult>
  )
}
