'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useRouter } from 'next/navigation'
import { useRef } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { PROFILE_LIMITS, type Me } from '@bookswap/shared'
import { LoaderCircle } from 'lucide-react'
import { FormStatus } from '@/components/Form/FormStatus'
import { useMediaQuery } from '@/app/lib/use-media-query'
import { TextField } from '@/components/Form/FormFields'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  BIO_WARN_FROM,
  normalizeHandleInput,
  profileChanges,
  profileFormSchema,
  toProfileFormValues,
} from '../model/profile-form'
import type { ProfileStat } from '../model/profile-view'
import { useAvatarUpload } from '../model/use-avatar-upload'
import { useHandleAvailability } from '../model/use-handle-availability'
import { useProfileSave } from '../model/use-profile-save'
import { useUnsavedChanges } from '../model/use-unsaved-changes'
import { AvatarPicker } from './AvatarPicker'
import { LeaveQuestion } from './LeaveQuestion'
import { ProfileStats } from './ProfileHero'
import { PROFILE_ACTION, PROFILE_CTA, ProfileCard } from './ProfileParts'

/** Where the form returns to — after a save, a cancel, or when nothing changed. */
const PROFILE_HREF = '/profile'

/** The canvas's breakpoint between the phone screen and the form in the card (spec, «Адаптив»). */
const WIDE = '(min-width: 48rem)'

/** «Скасувати» and «Зберегти» in the phone's bar (canvas `.hbtn`): 44 px, 16 px text, no box. */
const BAR_ACTION = 'h-11 gap-1.5 px-2 text-base hover:bg-(--canvas-subtle)'

/**
 * `/profile/edit` (BS-148, canvas «режим редагування»): from a tablet up the profile card turns into
 * the form and the rest of the page stays as it is; on a phone the form is a screen of its own, with
 * «Скасувати» and «Зберегти» in its bar and the question as a bottom sheet (sub-stage H). One form in
 * both: resizing the window keeps the draft.
 *
 * The draft lives only in this form's state — the fields in React Hook Form, the photo in
 * `useAvatarUpload`: nothing outside sees it until the server has accepted it on «Зберегти».
 * The form is left with `replace`, so Back from the profile does not reopen a finished edit.
 */
export function ProfileEditForm({
  user,
  stats,
  onSaved,
}: {
  user: Me
  stats: ProfileStat[] | undefined
  onSaved: (changes: Partial<Me>) => void
}) {
  const router = useRouter()
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    clearErrors,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(profileFormSchema),
    defaultValues: toProfileFormValues(user),
    // Checked when a field is left and on «Зберегти»; an error goes as soon as it is being fixed.
    mode: 'onBlur',
    reValidateMode: 'onBlur',
  })
  const handle = useWatch({ control, name: 'handle' })
  const bio = useWatch({ control, name: 'bio' })

  const handleCheck = useHandleAvailability(user.id, user.handle, handle)
  const avatar = useAvatarUpload(user.avatarUrl, onSaved)
  const save = useProfileSave({
    onSaved,
    // Through the guard, which first takes back the history entry it added (it is declared below:
    // it needs to know whether a save is in flight).
    leave: () => {
      unsaved.leave()
    },
    onHandleTaken: (message) => {
      setError('handle', { type: 'server', message }, { shouldFocus: true })
    },
    rebase: (saved) => {
      reset(toProfileFormValues({ ...user, ...saved }))
    },
    photo: avatar,
  })
  const changed = isDirty || avatar.changed
  const unsaved = useUnsavedChanges({
    dirty: changed,
    locked: save.saving,
    leave: () => {
      router.replace(PROFILE_HREF)
    },
    go: (href) => {
      router.push(href)
    },
  })
  const wide = useMediaQuery(WIDE)

  const handleError = errors.handle?.message
  // Only a problem is shown under the nickname: the quiet states («поточний», «перевіряємо», «вільний»)
  // stay silent, and «Зберегти» still waits for them (product decision, 27.10.2026).
  const handleProblem =
    handleError ?? (handleCheck.tone === 'error' ? handleCheck.message : undefined)
  const blocked = save.saving || handleCheck.blocksSave || handleError !== undefined

  const submit = handleSubmit((values) => {
    if (blocked) return

    const changes = profileChanges(values, user)

    // Only spaces were added, or a field was typed back, and the photo is as stored: nothing to send.
    if (changes === null && !avatar.changed) unsaved.leave()
    else save.save(changes)
  })

  const cancelButton = useRef<HTMLButtonElement>(null)
  const saveDisabled = !changed || blocked
  const bioWarn = bio.length >= BIO_WARN_FROM

  return (
    <ProfileCard
      aria-labelledby="profile-edit-title"
      // A phone gives the form the whole screen (canvas «Mobile / Редагування профілю»): no card.
      className="profile-edit max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:shadow-none md:p-6 lg:p-8"
    >
      <form
        noValidate
        onSubmit={(event) => {
          void submit(event)
        }}
      >
        {/* The whole form is locked while the save is in flight, not only its buttons: an edit made
            after «Зберегти» would not be in the request, and the answer closes the form — the edit
            would vanish silently. A disabled <fieldset>, not RHF's own `disabled`: that one drops the
            values from submit. */}
        <fieldset disabled={save.saving} className="m-0 min-w-0 border-0 p-0">
          {wide ? (
            <h1 id="profile-edit-title" className="sr-only">
              Редагувати профіль
            </h1>
          ) : (
            // Canvas, mobile: the screen's own bar — «Скасувати», the title, «Зберегти».
            <div className="profile-edit__bar sticky top-0 z-10 mb-6 grid grid-cols-[1fr_auto_1fr] items-center gap-1 border-b border-(--line) bg-(--canvas-surface) px-2 py-1.5">
              <Button
                ref={cancelButton}
                type="button"
                variant="ghost"
                className={cn(BAR_ACTION, 'justify-self-start font-medium')}
                onClick={unsaved.cancel}
              >
                Скасувати
              </Button>
              <h1 id="profile-edit-title" className="profile-edit__title">
                Редагувати профіль
              </h1>
              <Button
                type="submit"
                variant="ghost"
                aria-busy={save.saving}
                disabled={saveDisabled}
                className={cn(
                  BAR_ACTION,
                  'justify-self-end font-semibold text-(--canvas-accent) hover:text-(--canvas-accent-hover)',
                )}
              >
                {save.saving && (
                  <LoaderCircle aria-hidden="true" className="size-[18px] animate-spin" />
                )}
                {save.saving ? 'Зберігаємо…' : 'Зберегти'}
              </Button>
            </div>
          )}

          <div className="flex min-w-0 flex-col gap-5 md:gap-4 lg:flex-row lg:gap-7">
            <AvatarPicker user={user} avatar={avatar} />

            <div className="flex min-w-0 flex-1 flex-col gap-5 md:gap-4">
              {save.failure?.kind === 'connection' && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-(--canvas-danger-subtle) py-1.5 pr-2 pl-3.5 text-sm leading-5 font-medium text-(--canvas-danger-text)"
                >
                  <p className="m-0">
                    Не вдалося зберегти. Перевірте з’єднання — введені дані нікуди не зникнуть.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 px-3 text-sm font-semibold"
                    onClick={() => {
                      void submit()
                    }}
                  >
                    Спробувати ще
                  </Button>
                </div>
              )}
              {save.failure?.kind === 'request' && <FormStatus error={save.failure.error} />}

              {/* `items-start`: the nickname's status line makes its cell taller, and a stretched
                  `.field` (itself a grid) would spread the name's label and input over that height.
                  On two columns the nickname spans two rows: its error and retry fill the empty cell
                  beside «Місто» instead of growing the first row and pushing «Місто» down. */}
              <div className="grid items-start gap-x-4 gap-y-5 md:grid-cols-2 md:gap-y-4">
                <TextField
                  id="displayName"
                  label="Ім’я"
                  autoComplete="name"
                  required
                  error={errors.displayName?.message}
                  {...register('displayName', {
                    onChange: () => {
                      clearErrors('displayName')
                    },
                  })}
                />

                <div className="field md:row-span-2">
                  <label htmlFor="handle">Нік</label>
                  <div className="relative">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-(--canvas-muted)"
                    >
                      @
                    </span>
                    <Controller
                      control={control}
                      name="handle"
                      render={({ field }) => (
                        <input
                          id="handle"
                          ref={field.ref}
                          name={field.name}
                          value={field.value}
                          autoComplete="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          required
                          aria-describedby={
                            handleProblem === undefined ? undefined : 'handle-error'
                          }
                          aria-invalid={handleProblem !== undefined}
                          // `.field input` sets the padding outside any layer: only inline beats it.
                          style={{ paddingLeft: '1.75rem' }}
                          onBlur={field.onBlur}
                          onChange={(event) => {
                            clearErrors('handle')
                            field.onChange(normalizeHandleInput(event.target.value))
                          }}
                        />
                      )}
                    />
                  </div>
                  {handleProblem !== undefined && (
                    <p className="field__error" id="handle-error" role="alert">
                      {handleProblem}
                    </p>
                  )}
                  {handleError === undefined && handleCheck.canRetry && (
                    <button
                      type="button"
                      data-ui="button"
                      className="m-0 min-h-11 cursor-pointer justify-self-start border-0 bg-transparent p-0 text-sm font-semibold text-(--canvas-accent) underline"
                      onClick={handleCheck.retry}
                    >
                      Перевірити ще раз
                    </button>
                  )}
                </div>

                <div className="field">
                  <label htmlFor="city">
                    Місто <OptionalMark />
                  </label>
                  <input
                    id="city"
                    autoComplete="address-level2"
                    maxLength={PROFILE_LIMITS.cityMax}
                    aria-invalid={errors.city !== undefined || undefined}
                    aria-describedby={errors.city === undefined ? undefined : 'city-error'}
                    {...register('city', {
                      onChange: () => {
                        clearErrors('city')
                      },
                    })}
                  />
                  {errors.city?.message !== undefined && (
                    <p className="field__error" id="city-error" role="alert">
                      {errors.city.message}
                    </p>
                  )}
                </div>

                {/* Canvas: the counter in the label's row, amber near the limit (PO decision 6). */}
                <div className="field md:col-span-2">
                  <div className="flex items-baseline justify-between gap-3">
                    <label htmlFor="bio">
                      Про себе <OptionalMark />
                    </label>
                    <span
                      className={cn(
                        'text-xs leading-5 font-semibold tabular-nums',
                        bioWarn ? 'text-(--canvas-warning-text)' : 'text-(--canvas-muted)',
                      )}
                    >
                      {bio.length}/{PROFILE_LIMITS.bioMax}
                    </span>
                  </div>
                  <textarea
                    id="bio"
                    rows={3}
                    maxLength={PROFILE_LIMITS.bioMax}
                    aria-invalid={errors.bio !== undefined || undefined}
                    aria-describedby={errors.bio === undefined ? undefined : 'bio-error'}
                    {...register('bio', {
                      onChange: () => {
                        clearErrors('bio')
                      },
                    })}
                  />
                  {errors.bio?.message !== undefined && (
                    <p className="field__error" id="bio-error" role="alert">
                      {errors.bio.message}
                    </p>
                  )}
                </div>
              </div>

              {wide ? (
                <>
                  <LeaveQuestion look="inline" unsaved={unsaved} returnFocus={cancelButton} />
                  <div className="flex flex-wrap justify-end gap-2.5">
                    <Button
                      ref={cancelButton}
                      type="button"
                      variant="outline"
                      className={PROFILE_ACTION}
                      onClick={unsaved.cancel}
                    >
                      Скасувати
                    </Button>
                    <Button type="submit" disabled={saveDisabled} className={PROFILE_CTA}>
                      {save.saving && (
                        <LoaderCircle aria-hidden="true" className="size-[18px] animate-spin" />
                      )}
                      {save.saving ? 'Зберігаємо…' : 'Зберегти'}
                    </Button>
                  </div>
                </>
              ) : (
                <p className="m-0 text-[13px] leading-[18px] text-(--canvas-muted)">
                  Ім’я, нік і фото бачать ваші друзі та друзі друзів, якщо ви відкрили їм
                  бібліотеку.
                </p>
              )}
            </div>
          </div>
        </fieldset>
      </form>

      {!wide && <LeaveQuestion look="sheet" unsaved={unsaved} returnFocus={cancelButton} />}

      {wide && <ProfileStats stats={stats} />}
    </ProfileCard>
  )
}

/** «(необов’язково)» after a label: lighter, as in the canvas. Part of the label's name all the same. */
function OptionalMark() {
  return <span className="font-normal text-(--canvas-muted)">(необов’язково)</span>
}
