'use client'

import Link from 'next/link'
import { useRef } from 'react'
import type { PersonProfile as Profile, PublicUser, VisibleLibraryResponse } from '@bookswap/shared'
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  BanIcon,
  ChevronLeftIcon,
  EllipsisIcon,
  UserMinusIcon,
} from 'lucide-react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { UserAvatar } from '@/components/Friends/UserAvatar'
import { Skeleton } from '@/components/ui/skeleton'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  headerMeta,
  historyLines,
  loanBannerOf,
  type ProfileView,
} from '../model/person-profile-view'
import { shelfCounts } from '../model/person-shelf-view'
import { useFriendShelf } from '../model/use-friend-shelf'
import { usePersonActions, usePersonProfile, type PersonActions } from '../model/use-person-profile'
import { PersonShelf } from './PersonShelf'

/**
 * BS-154, canvas «Профіль друга» on `/u/<handle>`: the header with the pair's actions, the most urgent
 * loan between us, the counters, the shelf, and beside it our shared history.
 *
 * This component only picks the mode from `GET /users/:id/profile` and keeps what must survive a
 * change of it (the actions' confirmation and failure). The page itself is `PairView`, drawn per
 * relation: when the pair changes — a friendship ended, a request accepted — it is drawn anew, and
 * the shelf (`GET /users/:id/library`, §9) is read for the new pair instead of kept from the old.
 * A refusal draws nothing of the profile at all.
 */
export function PersonProfile({ person }: { person: PublicUser }) {
  const { view, reload } = usePersonProfile(person.id)
  const actions = usePersonActions(person)

  return (
    <main className="page canvas-theme person-page">
      <Link className="person-back" href="/friends">
        <ChevronLeftIcon aria-hidden="true" />
        Друзі
      </Link>

      {actions.failure !== undefined && (
        <div className="alert alert--error person-alert" role="alert">
          <p>{actions.failure}</p>
        </div>
      )}

      {view.kind === 'ready' ? (
        <PairView
          key={view.profile.relation}
          person={person}
          profile={view.profile}
          actions={actions}
          reloadProfile={reload}
        />
      ) : (
        <ProfileStatus person={person} view={view} onRetry={reload} />
      )}

      <ConfirmDialog
        open={view.kind === 'ready' && actions.confirmation !== undefined}
        title={actions.confirmation?.title ?? ''}
        description={actions.confirmation?.description}
        confirmLabel={actions.confirmation?.confirmLabel ?? 'Підтвердити'}
        pending={actions.pending}
        onConfirm={actions.runConfirmed}
        onCancel={actions.dismiss}
      />
    </main>
  )
}

/** The header card while there is no profile to draw: the public name and avatar only (§9). */
function ProfileStatus({
  person,
  view,
  onRetry,
}: {
  person: PublicUser
  view: Exclude<ProfileView, { kind: 'ready' }>
  onRetry: () => unknown
}) {
  return (
    <>
      <section className="person-card person-head" aria-label="Профіль">
        <div className="person-head__top">
          <UserAvatar user={person} variant="pastel" className="person-head__avatar" />
          <div className="person-head__who">
            <h1 className="person-head__name">{person.displayName}</h1>
            {view.kind === 'loading' && (
              <span className="person-head__meta" aria-label="Завантажую профіль">
                <Skeleton className="h-5 w-56" />
              </span>
            )}
          </div>
        </div>
      </section>

      {view.kind === 'unavailable' && (
        <div className="person-empty">
          <h2 className="person-empty__title">Профіль недоступний</h2>
          <p className="person-empty__text">Цей профіль і бібліотека зараз вам недоступні.</p>
          <Link className="person-button person-button--secondary" href="/friends">
            До друзів
          </Link>
        </div>
      )}

      {view.kind === 'failed' && (
        <div className="person-empty" role="alert">
          <p className="person-empty__text">{view.message}</p>
          <button
            type="button"
            className="person-button person-button--secondary"
            onClick={() => void onRetry()}
          >
            Спробувати ще раз
          </button>
        </div>
      )}
    </>
  )
}

/**
 * Everything the profile lets this viewer see, for one relation. Keyed by it from `PersonProfile`:
 * the shelf below was read for this pair, and a new pair gets a new read, never this one.
 */
function PairView({
  person,
  profile,
  actions,
  reloadProfile,
}: {
  person: PublicUser
  profile: Profile
  actions: PersonActions
  reloadProfile: () => Promise<unknown>
}) {
  const shelf = useFriendShelf(person.id)
  const reloadShelf = shelf.reload
  const onRequested = () => Promise.all([reloadShelf(), reloadProfile()])

  return (
    <>
      <section className="person-card person-head" aria-label="Профіль">
        <div className="person-head__top">
          <UserAvatar user={profile.user} variant="pastel" className="person-head__avatar" />
          <div className="person-head__who">
            <h1 className="person-head__name">{profile.user.displayName}</h1>
            <p className="person-head__meta">{headerMeta(profile).join(' · ')}</p>
            {profile.details?.bio != null && profile.details.bio !== '' && (
              <p className="person-head__bio">{profile.details.bio}</p>
            )}
          </div>
          <HeaderActions relation={profile.relation} person={person} actions={actions} />
        </div>

        <LoanBannerView profile={profile} />

        <Counters
          shelf={shelf.shelf}
          hidden={shelf.shelf === undefined && isClosed(shelf.state)}
          loans={profile.loans.total}
        />
      </section>

      <div className="person-cols">
        <section className="person-shelf" aria-labelledby="person-shelf-title">
          <h2 id="person-shelf-title" className="person-section-title">
            Бібліотека
          </h2>
          <ShelfBody
            shelf={shelf}
            friends={profile.relation === 'FRIENDS'}
            ownerName={person.displayName}
            onRequested={onRequested}
          />
        </section>

        <Aside profile={profile} />
      </div>
    </>
  )
}

type ShelfState = ReturnType<typeof useFriendShelf>

/** A shelf the access rules close to this viewer (§9): 403, not a failure to retry. */
function isClosed(state: ShelfState['state']): boolean {
  return state.status === 'error' && state.httpStatus === 403
}

/** What the viewer can do about the pair: what the relation allows, nothing a 403 would refuse. */
function HeaderActions({
  relation,
  person,
  actions,
}: {
  relation: Profile['relation']
  person: PublicUser
  actions: PersonActions
}) {
  const trigger = useRef<HTMLButtonElement>(null)

  switch (relation) {
    case 'FRIENDS':
      return (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <button
                ref={trigger}
                type="button"
                className="person-button person-button--secondary person-head__menu"
                disabled={actions.pending}
                aria-label={`Інші дії: ${person.displayName}`}
              >
                <EllipsisIcon aria-hidden="true" />
              </button>
            }
          />
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuGroup>
              <DropdownMenuItem onClick={actions.confirmRemove}>
                <UserMinusIcon aria-hidden="true" />
                Видалити з друзів
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={actions.confirmBlock}>
                <BanIcon aria-hidden="true" />
                Заблокувати
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )
    case 'NONE':
    case 'REQUEST_RECEIVED':
      // §6.2: a request to someone who asked first is the consent — one call either way.
      return (
        <button
          type="button"
          className="person-button person-button--primary person-head__action"
          disabled={actions.pending}
          onClick={actions.request}
        >
          {relation === 'NONE' ? 'Додати в друзі' : 'Прийняти запит'}
        </button>
      )
    case 'REQUEST_SENT':
      return <span className="person-head__note">Запит у друзі надіслано</span>
    case 'SELF':
      return (
        <Link
          className="person-button person-button--secondary person-head__action"
          href="/profile"
        >
          Мій профіль
        </Link>
      )
    case 'BLOCKED_BY_ME':
    case 'BLOCKED_ME':
      // The server answers a blocked pair with 404: the page never gets here with one.
      return null
  }
}

function LoanBannerView({ profile }: { profile: Profile }) {
  const banner = loanBannerOf(profile.loans.open)

  if (banner === null) return null

  return (
    <div className="person-banner" data-tone={banner.tone}>
      <p className="person-banner__text">
        {banner.lead !== null && <b>{banner.lead} </b>}
        {banner.text}
      </p>
      <Link
        className="person-button person-button--secondary person-banner__action"
        href={banner.href}
      >
        {banner.action}
      </Link>
    </div>
  )
}

/**
 * The three canvas counters. The shelf ones come from the shelf this viewer sees — the same numbers
 * the friends list card shows; a closed shelf or one still loading shows «—», never a false zero.
 */
function Counters({
  shelf,
  hidden,
  loans,
}: {
  shelf: VisibleLibraryResponse | undefined
  hidden: boolean
  loans: number
}) {
  const counts = shelf === undefined ? undefined : shelfCounts(shelf.groups)
  const shown = (value: number | undefined) => (value === undefined ? '—' : String(value))

  return (
    <dl className="person-stats" aria-busy={counts === undefined && !hidden}>
      <Stat value={shown(counts?.copies)} long="книжок у бібліотеці" short="книжки" />
      <Stat value={shown(counts?.requestable)} long="можна попросити зараз" short="доступні" />
      <Stat value={String(loans)} long="позик між вами" short="позик разом" />
    </dl>
  )
}

function Stat({ value, long, short }: { value: string; long: string; short: string }) {
  return (
    // The term first, as a list of terms is read; the canvas draws the number above it (CSS).
    <div className="person-stat">
      <dt className="person-stat__label">
        <span className="person-stat__long">{long}</span>
        <span className="person-stat__short" aria-hidden="true">
          {short}
        </span>
      </dt>
      <dd className="person-stat__value">{value}</dd>
    </div>
  )
}

function ShelfBody({
  shelf,
  friends,
  ownerName,
  onRequested,
}: {
  shelf: ShelfState
  /** A friend's shelf closed to friends is the owner's choice; anyone else's, a friendship away. */
  friends: boolean
  ownerName: string
  onRequested: () => Promise<unknown>
}) {
  if (shelf.shelf !== undefined) {
    return (
      <>
        {shelf.backgroundErrorMessage !== undefined && (
          <p className="person-note" role="alert">
            {shelf.backgroundErrorMessage}
          </p>
        )}
        <PersonShelf shelf={shelf.shelf} onRequested={onRequested} />
      </>
    )
  }

  if (isClosed(shelf.state)) {
    return (
      <div className="person-empty">
        <h3 className="person-empty__title">Бібліотеку приховано</h3>
        <p className="person-empty__text">
          {friends
            ? `${ownerName} не показує свою бібліотеку навіть друзям.`
            : `${ownerName} не показує бібліотеку тим, хто не в друзях.`}
        </p>
      </div>
    )
  }

  if (shelf.state.status === 'error') {
    return (
      <div className="person-empty" role="alert">
        <p className="person-empty__text">{shelf.state.message}</p>
        <button
          type="button"
          className="person-button person-button--secondary"
          onClick={() => void shelf.reload()}
        >
          Спробувати ще раз
        </button>
      </div>
    )
  }

  return (
    <ul className="person-books" aria-label="Завантажую бібліотеку">
      {[0, 1, 2, 3].map((item) => (
        <li key={item} className="person-book">
          <Skeleton className="aspect-[2/3] w-full rounded-md" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </li>
      ))}
    </ul>
  )
}

/**
 * «Спільна історія». The canvas puts the mutual friends under it; who may see those is an open
 * product decision, and until it is made the server sends none and the block is not drawn.
 */
function Aside({ profile }: { profile: Profile }) {
  const lines = historyLines(profile.loans.history)

  if (profile.relation === 'SELF') return null

  return (
    <aside className="person-aside">
      <section className="person-card person-side" aria-labelledby="person-history-title">
        <h2 id="person-history-title" className="person-side__title">
          Спільна історія
        </h2>
        {lines.length === 0 ? (
          <p className="person-side__empty">Ви ще не позичали книжок одне одному.</p>
        ) : (
          <ul className="person-history">
            {lines.map((line) => (
              <li key={line.key} className="person-history__item" data-direction={line.direction}>
                <span className="person-history__icon" aria-hidden="true">
                  {line.direction === 'in' ? <ArrowDownLeftIcon /> : <ArrowUpRightIcon />}
                </span>
                <span className="person-history__text">
                  <span>{line.text}</span>
                  <span className="person-history__when">{line.when}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  )
}
