'use client'

import Link from 'next/link'
import { useState } from 'react'
import { VISIBILITY, type Visibility } from '@bookswap/shared'
import { ApiRequestError, describeError } from '@/app/lib/api'
import { Check } from 'lucide-react'
import { FormStatus } from '@/components/Form/FormStatus'
import { SwitchRow } from '@/components/ui/switch'
import { resendEmailVerification } from '../api/profile-requests'
import type { ProfileSettingsController } from '../model/use-profile-settings'
import { ProfileCard } from './ProfileParts'

/** The profile's own wording: it says who sees the library, not only the value's name. */
const VISIBILITY_LABELS: Record<Visibility, string> = {
  PUBLIC: 'Публічна — бачить будь-хто',
  FRIENDS: 'Для друзів',
  PRIVATE: 'Приватна — тільки я',
}

const FIELDS = ['libraryVisibility', 'showHolderNames'] as const

/**
 * What PROF-01 keeps on the page and the canvas has no place for: the email and its confirmation,
 * the library's default visibility and whether friends see who has my books. The two settings are
 * saved at once, as the lending ones beside them.
 */
export function AccountCard({
  email,
  emailVerified,
  settings,
}: {
  email: string
  emailVerified: boolean
  settings: ProfileSettingsController
}) {
  const { shown, save, saving } = settings
  const error = settings.errorFor(FIELDS)

  return (
    <ProfileCard aria-labelledby="profile-account" className="flex flex-col gap-3 px-6 py-5">
      <h2 id="profile-account" className="m-0 text-lg leading-[26px] font-semibold">
        Акаунт
      </h2>
      <p className="m-0 text-[15px] break-all">{email}</p>

      {!emailVerified && <EmailVerificationNotice />}

      {/* Canvas: one card per choice, native radios, so the arrow keys move the choice. */}
      <fieldset className="m-0 mt-1 flex min-w-0 flex-col gap-2 border-0 p-0" disabled={saving}>
        <legend className="mb-2 p-0 text-[15px] leading-[21px] font-semibold">
          Видимість бібліотеки за замовчуванням
        </legend>
        {VISIBILITY.map((visibility) => (
          <label key={visibility} className="profile-option">
            <input
              type="radio"
              name="profile-library-visibility"
              value={visibility}
              checked={shown.libraryVisibility === visibility}
              aria-describedby="profile-library-visibility-hint"
              onChange={() => {
                save({ libraryVisibility: visibility })
              }}
            />
            <span className="text-[15px] leading-[21px] font-medium">
              {VISIBILITY_LABELS[visibility]}
            </span>
          </label>
        ))}
        <span
          id="profile-library-visibility-hint"
          className="text-[13px] leading-[18px] text-(--canvas-muted)"
        >
          Так бачитимуть нові книжки. Кожну книжку можна змінити окремо.
        </span>
      </fieldset>
      <SwitchRow
        label="Друзі бачитимуть, хто читає мої книжки"
        description="Ім’я читача видно на сторінці книжки"
        checked={shown.showHolderNames}
        disabled={saving}
        onCheckedChange={(showHolderNames) => {
          save({ showHolderNames })
        }}
      />

      {error !== undefined && (
        <p role="alert" className="m-0 text-sm text-(--error)">
          {error}
        </p>
      )}

      <Link
        className="inline-flex min-h-11 items-center self-start text-[15px] font-semibold text-(--canvas-accent) no-underline hover:text-(--canvas-accent-hover)"
        href="/notifications/settings"
      >
        Налаштування сповіщень
      </Link>
    </ProfileCard>
  )
}

/** Once sent, the notice says so for as long as the profile page stays open. */
function EmailVerificationNotice() {
  const [sent, setSent] = useState(false)
  const [failure, setFailure] = useState<unknown>()

  async function resend(): Promise<void> {
    setFailure(undefined)

    try {
      await resendEmailVerification()
      setSent(true)
    } catch (error) {
      setFailure(error instanceof ApiRequestError ? error : new Error(describeError(error)))
    }
  }

  return (
    <>
      <div
        role="status"
        className="flex flex-col gap-1 rounded-[10px] bg-(--canvas-warning-subtle) px-3.5 py-3"
      >
        <p className="m-0 text-sm leading-5 font-semibold text-(--canvas-warning-text)">
          Адресу ще не підтверджено
        </p>
        <p className="m-0 text-[13px] leading-[18px]">
          Без підтвердження листи про позики й нагадування не надходитимуть.
        </p>
        {sent ? (
          <p className="m-0 inline-flex min-h-8 items-center gap-1.5 text-sm font-semibold text-(--canvas-accent)">
            <Check aria-hidden="true" className="size-[18px]" />
            Лист надіслано — перевірте пошту.
          </p>
        ) : (
          <button
            type="button"
            data-ui="button"
            className="-mt-1 -mb-2.5 min-h-11 cursor-pointer self-start border-0 bg-transparent p-0 text-sm font-semibold text-(--canvas-accent) underline"
            onClick={() => void resend()}
          >
            Надіслати лист ще раз
          </button>
        )}
      </div>
      <FormStatus error={failure} />
    </>
  )
}
