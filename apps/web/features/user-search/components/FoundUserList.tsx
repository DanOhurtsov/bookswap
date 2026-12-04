import Link from 'next/link'
import type { FriendRelation, UserSearchResult } from '@bookswap/shared'
import { CheckIcon, LoaderCircleIcon } from 'lucide-react'
import { personHref } from '@/app/lib/person-href'
import { UserAvatar } from '@/components/Friends/UserAvatar'
import { cn } from '@/lib/utils'
import type { FoundUserActions } from '../model/use-found-user-actions'

/**
 * What a row says about the relation and whether the name links to the person's library. The
 * colour of the line is keyed on the relation in CSS (`data-relation`); the words carry the meaning.
 *
 * A blocked pair cannot see each other's library: no link to a page that would refuse.
 */
const RELATIONS: Record<FriendRelation, { label: string; linked: boolean }> = {
  NONE: { label: 'Ще не друзі', linked: true },
  REQUEST_SENT: { label: 'Запит надіслано — чекає на відповідь', linked: true },
  REQUEST_RECEIVED: { label: 'Хоче додати вас у друзі', linked: true },
  FRIENDS: { label: 'Уже друзі', linked: true },
  BLOCKED_BY_ME: { label: 'Ви заблокували цю людину', linked: false },
  BLOCKED_ME: { label: 'Ця людина вас заблокувала', linked: false },
}

type FoundUserListProps = {
  results: readonly UserSearchResult[]
  actions: FoundUserActions
}

/** Found people with their relation and action. */
export function FoundUserList({ results, actions }: FoundUserListProps) {
  return (
    <ul className="user-search__list" aria-label="Знайдені люди">
      {results.map((result) => (
        <FoundUserRow key={result.user.id} result={result} actions={actions} />
      ))}
    </ul>
  )
}

type FoundUserRowProps = {
  result: UserSearchResult
  actions: FoundUserActions
}

function FoundUserRow({ result, actions }: FoundUserRowProps) {
  const { user, relation } = result
  const { label, linked } = RELATIONS[relation]
  const acceptFailed =
    relation === 'REQUEST_RECEIVED' && actions.acceptStateOf(user.id).status === 'failed'

  return (
    <li className="user-search__row" data-relation={relation}>
      {/* The name's link covers the avatar and both lines: the canvas's whole «who» is one target. */}
      <div className="user-search__who">
        <UserAvatar user={user} variant="pastel" className="user-search__avatar" />
        <div className="user-search__who-text">
          <p className="user-search__name">
            {linked ? (
              <Link href={personHref(user)} className="user-search__name-link">
                {user.displayName}
              </Link>
            ) : (
              <span>{user.displayName}</span>
            )}{' '}
            <span className="user-search__handle">@{user.handle}</span>
          </p>
          <p className="user-search__relation">{label}</p>
          {acceptFailed && (
            <p className="user-search__row-error" role="alert">
              Не вдалося завантажити запит у друзі.
            </p>
          )}
        </div>
      </div>
      <RelationAction result={result} actions={actions} />
    </li>
  )
}

function RelationAction({ result, actions }: FoundUserRowProps) {
  const { user, relation } = result
  const busy = actions.pending.length > 0
  const pendingHere = actions.pending.some((action) => action.userId === user.id)

  switch (relation) {
    case 'NONE':
      return (
        <ActionButton
          tone="primary"
          label={`Додати в друзі: ${user.displayName}`}
          pendingText={pendingHere ? 'Надсилаємо…' : undefined}
          disabled={busy}
          onClick={() => actions.run({ kind: 'request', userId: user.id })}
        >
          Додати
        </ActionButton>
      )
    case 'REQUEST_RECEIVED':
      return <AcceptAction userId={user.id} name={user.displayName} actions={actions} busy={busy} />
    case 'BLOCKED_BY_ME':
      return (
        <ActionButton
          tone="secondary"
          label={`Розблокувати: ${user.displayName}`}
          pendingText={pendingHere ? 'Знімаємо…' : undefined}
          disabled={busy}
          onClick={() => actions.run({ kind: 'unblock', userId: user.id })}
        >
          Розблокувати
        </ActionButton>
      )
    case 'REQUEST_SENT':
      // The relation line already says it in words; this is the canvas's settled button.
      return (
        <span className="user-search__sent" aria-hidden="true">
          <CheckIcon />
          <span className="user-search__sent-long">Запит надіслано</span>
          <span className="user-search__sent-short">Надіслано</span>
        </span>
      )
    case 'FRIENDS':
    case 'BLOCKED_ME':
      return null
  }
}

type AcceptActionProps = {
  userId: string
  name: string
  actions: FoundUserActions
  busy: boolean
}

/** «Прийняти» answers a friendship row whose id comes from `GET /friends/requests`. */
function AcceptAction({ userId, name, actions, busy }: AcceptActionProps) {
  const state = actions.acceptStateOf(userId)

  switch (state.status) {
    case 'loading':
      return (
        <ActionButton tone="primary" disabled>
          Перевіряємо…
        </ActionButton>
      )
    case 'failed':
      return (
        <ActionButton tone="secondary" onClick={actions.retryAccept}>
          Повторити
        </ActionButton>
      )
    case 'ready':
      return (
        <ActionButton
          tone="primary"
          label={`Прийняти запит: ${name}`}
          disabled={busy}
          onClick={() => actions.run({ kind: 'accept', userId, requestId: state.requestId })}
        >
          Прийняти
        </ActionButton>
      )
    case 'unavailable':
      return null
  }
}

const TONE_CLASS = {
  primary: 'user-search__button--primary',
  secondary: 'user-search__button--secondary',
} as const

type ActionButtonProps = {
  tone: keyof typeof TONE_CLASS
  /** The name with the person in it (canvas `aria-label`); a pending button is named by its text. */
  label?: string
  /** This row's action is on its way: the text says so, with a spinner. */
  pendingText?: string | undefined
  disabled?: boolean
  onClick?: () => void
  children: string
}

function ActionButton({
  tone,
  label,
  pendingText,
  disabled,
  onClick,
  children,
}: ActionButtonProps) {
  const pending = pendingText !== undefined

  return (
    <button
      type="button"
      className={cn('user-search__button', TONE_CLASS[tone])}
      aria-label={pending ? undefined : label}
      aria-busy={pending || undefined}
      disabled={disabled}
      onClick={onClick}
    >
      {pending && <LoaderCircleIcon className="motion-safe:animate-spin" aria-hidden="true" />}
      {pendingText ?? children}
    </button>
  )
}
