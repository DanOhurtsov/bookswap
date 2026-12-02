'use client'

import type { Me } from '@bookswap/shared'
import { useSession } from '@/app/lib/use-session'
import { useGuestRedirect } from '@/app/lib/use-login-redirect'
import { FormStatus } from '@/components/Form/FormStatus'
import { CloudOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { useInviteLink } from '../model/use-invite-link'
import { useProfileSettings } from '../model/use-profile-settings'
import { useProfileSummary } from '../model/use-profile-summary'
import { AccountCard } from './AccountCard'
import { FriendsCard } from './FriendsCard'
import { LendingSettingsCard } from './LendingSettingsCard'
import { ProfileActivity } from './ProfileActivity'
import { ProfileEditForm } from './ProfileEditForm'
import { ProfileHero } from './ProfileHero'
import { PROFILE_CARD, PROFILE_CTA, ProfileCard } from './ProfileParts'
import { ProfileShelf } from './ProfileShelf'
import { ReliabilityCard } from './ReliabilityCard'

/** `/profile` shows the profile; `/profile/edit` puts the edit form in place of its card. */
export type ProfileMode = 'view' | 'edit'

/**
 * `/profile` and `/profile/edit`: the signed-in user's own profile. The guard lives here, the profile
 * below it, so nothing reads a summary, saves a setting or checks a nickname before there is an owner.
 * Every state is a `.canvas-theme` page, the loading one too: the canvas palette (globals.css) holds
 * from the first paint on.
 */
export function ProfileScreen({ mode = 'view' }: { mode?: ProfileMode }) {
  const { state, updateUser } = useSession()

  // Both profile routes return here after sign-in, including their query and fragment.
  useGuestRedirect(state.status)

  if (state.status === 'loading') {
    return (
      <main className="page canvas-theme">
        <h1 className="sr-only">Профіль</h1>
        <p role="status" className="sr-only">
          Завантажую профіль…
        </p>
        <ProfilePlaceholder />
      </main>
    )
  }

  if (state.status === 'error') {
    return (
      <main className="page canvas-theme">
        <h1>Профіль</h1>
        <FormStatus error={new Error(state.message)} />
      </main>
    )
  }

  if (state.status === 'guest') {
    return (
      <main className="page canvas-theme">
        <h1>Профіль</h1>
        <p className="status status--pending">Потрібен вхід. Переадресовую…</p>
      </main>
    )
  }

  // Keyed by user: another account in the same tab is another profile, not an edit of this one.
  return (
    <ProfileContent key={state.user.id} mode={mode} user={state.user} updateUser={updateUser} />
  )
}

type ProfileContentProps = {
  mode: ProfileMode
  user: Me
  updateUser: (userId: string, changes: Partial<Me>) => void
}

/**
 * BS-148: the profile page (canvas «Profile Page»). The card and the settings render from the session
 * at once; the numbers, books, activity, reliability and friends come with one summary request. The
 * invite and settings controllers live here because two places on the page share each of them.
 */
function ProfileContent({ mode, user, updateUser }: ProfileContentProps) {
  const summary = useProfileSummary(user.id)
  const invite = useInviteLink()
  // Every save here is about this user: its answer reaches the session only while they are signed in.
  const onSaved = (changes: Partial<Me>) => {
    updateUser(user.id, changes)
  }
  const settings = useProfileSettings(user, onSaved)
  const { view } = summary
  const stats = view.kind === 'ready' ? view.stats : undefined

  return (
    // The canvas container is 1120 px; `.page` keeps the app's gutters around it.
    <main className="page canvas-theme">
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-8">
        {mode === 'edit' ? (
          <ProfileEditForm user={user} stats={stats} onSaved={onSaved} />
        ) : (
          <ProfileHero user={user} stats={stats} invite={invite} />
        )}

        {/* On a phone the edit form is a screen of its own (canvas «Mobile / Редагування профілю»). */}
        <div className={cn('flex flex-col gap-8', mode === 'edit' && 'max-md:hidden')}>
          {view.kind === 'error' && (
            // Canvas «Профіль — стани сторінки», «Помилка»: a card of its own, the retry as the CTA.
            <ProfileCard className="flex flex-col items-center gap-2 px-6 py-10 text-center">
              <span
                aria-hidden="true"
                className="mb-1 inline-flex size-14 items-center justify-center rounded-full bg-(--canvas-subtle) text-(--canvas-muted)"
              >
                <CloudOff className="size-6" />
              </span>
              <p role="alert" className="m-0 max-w-[440px] text-[15px] leading-[22px]">
                {view.message}
              </p>
              <Button type="button" className={cn(PROFILE_CTA, 'mt-2.5')} onClick={summary.retry}>
                Спробувати ще
              </Button>
            </ProfileCard>
          )}

          {/* Canvas order below a desktop: the books, the side cards, then the activity (tablet board).
            The DOM keeps that order too, so it is also the reading order; from a desktop up a grid puts
            the activity under the books and the side cards in the second column. `auto 1fr` rows: a
            side column taller than the books grows the second row, never the gap above the activity. */}
          <div className="flex flex-col gap-8 lg:grid lg:grid-cols-[minmax(0,1fr)_336px] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8 lg:gap-y-10">
            <div className="min-w-0 lg:col-start-1 lg:row-start-1">
              {view.kind === 'ready' ? (
                <ProfileShelf books={view.books} />
              ) : (
                view.kind === 'loading' && <SummaryPlaceholder />
              )}
            </div>

            {/* `minmax(0, 1fr)`: a track sized by its content let the friends rail widen the page. */}
            <aside className="grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-2 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:flex lg:flex-col">
              {view.kind === 'ready' && (
                <>
                  <ReliabilityCard reliability={view.reliability} />
                  <FriendsCard friends={view.friends} invite={invite} />
                </>
              )}
              <div className="md:col-span-2">
                <LendingSettingsCard settings={settings} />
              </div>
              <div className="md:col-span-2">
                <AccountCard
                  email={user.email}
                  emailVerified={user.emailVerified}
                  settings={settings}
                />
              </div>
            </aside>

            {view.kind === 'ready' && (
              <div className="min-w-0 lg:col-start-1 lg:row-start-2">
                <ProfileActivity lines={view.activity} />
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}

/**
 * Canvas «Профіль — стани сторінки», «Завантаження»: the card's shape and a row of cards, until the
 * session says whose profile it is.
 */
function ProfilePlaceholder() {
  return (
    <div aria-hidden="true" className="mx-auto flex w-full max-w-[1120px] flex-col gap-4">
      <div className={cn(PROFILE_CARD, 'flex items-center gap-5 p-6')}>
        <Skeleton className="size-[88px] shrink-0 rounded-full" />
        <div className="flex flex-1 flex-col gap-2.5">
          <Skeleton className="h-7 w-2/5" />
          <Skeleton className="h-3.5 w-3/5" />
          <Skeleton className="h-3.5 w-[30%]" />
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {[0, 1, 2].map((slot) => (
          <div key={slot} className={cn(PROFILE_CARD, 'flex flex-col gap-2 p-4')}>
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-3 w-[70%]" />
          </div>
        ))}
      </div>
    </div>
  )
}

/** The shape of the books while the summary loads, so the page does not jump. */
function SummaryPlaceholder() {
  return <Skeleton aria-hidden="true" className="h-72" />
}
