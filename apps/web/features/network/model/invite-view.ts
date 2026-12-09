import type {
  AcceptInvitationResponse,
  PublicUser,
  ResolveInvitationResponse,
} from '@bookswap/shared'
import { ApiRequestError, describeError } from '@/app/lib/api'
import { personHref } from '@/app/lib/person-href'

export type InviteLink = {
  label: string
  href: string
  tone: 'primary' | 'secondary'
}

export type InviteBadge = { label: string; tone: 'accent' }

/** What became of the invitation, drawn on the inviter's card. */
export type InviteResult = {
  badge: InviteBadge | null
  title: string
  text: string
  links: readonly InviteLink[]
}

/** A card without the inviter: what the page knows instead, and where to go from here. */
export type InviteNotice = {
  icon: 'declined'
  tone: 'neutral'
  title: string
  text: string
  links: readonly InviteLink[]
}

export type InviteView =
  | { kind: 'checking' }
  | { kind: 'offer'; inviter: PublicUser; isAccepting: boolean }
  | { kind: 'result'; inviter: PublicUser; result: InviteResult }
  | { kind: 'notice'; notice: InviteNotice }
  /** Not drawn from the canvas yet: the previous wording, with the inviter when it is known. */
  | { kind: 'previous'; inviter: PublicUser | null; message: string; isAlert: boolean }

/** `POST /invitations/resolve`: what the page knows about the invitation. */
export type ResolveFacts =
  | { status: 'checking' }
  | { status: 'failed'; error: unknown }
  | { status: 'ready'; resolved: ResolveInvitationResponse }

/** `POST /invitations/accept`: sent only after «Прийняти дружбу». */
export type AcceptFacts =
  | { status: 'idle' }
  | { status: 'accepting' }
  | { status: 'accepted'; answer: AcceptInvitationResponse }
  | { status: 'failed'; error: unknown }

export type InviteFacts = {
  resolve: ResolveFacts
  accept: AcceptFacts
  /** «Не зараз»: nothing was sent, and nothing will be. */
  isDeclined: boolean
}

const FRIENDS_HREF = '/friends'
const CATALOG_HREF = '/catalog'

const DECLINED: InviteNotice = {
  icon: 'declined',
  tone: 'neutral',
  title: 'Дружбу не створено',
  text: 'Поки запрошення чинне, посилання можна відкрити ще раз і прийняти пізніше.',
  links: [{ label: 'До друзів', href: FRIENDS_HREF, tone: 'secondary' }],
}

const PREVIOUS_MESSAGES = {
  FRIENDS: 'Ви вже друзі.',
  EXPIRED: 'Строк дії цього запрошення минув. Попросіть запрошувача надіслати нове.',
  REVOKED: 'Запрошувач відкликав це запрошення.',
  EXHAUSTED: 'Це запрошення вже використано максимальну кількість разів.',
  SELF: 'Це ваше власне запрошення — поділіться ним з друзями.',
  ALREADY_ACCEPTED: 'Ви вже прийняли це запрошення.',
  INVALID: 'Запрошення недійсне.',
} as const

/** The one decision of `/invite`: which card the facts draw. */
export function toInviteView({ resolve, accept, isDeclined }: InviteFacts): InviteView {
  if (isDeclined) return { kind: 'notice', notice: DECLINED }
  if (resolve.status === 'checking') return { kind: 'checking' }
  if (resolve.status === 'failed') return failed(resolve.error, null)

  const { resolved } = resolve

  switch (accept.status) {
    case 'idle':
      return resolvedView(resolved)
    case 'accepting':
      return { kind: 'offer', inviter: resolved.inviter, isAccepting: true }
    case 'accepted':
      return { kind: 'result', inviter: accept.answer.inviter, result: accepted(accept.answer) }
    case 'failed':
      return acceptFailed(accept.error, resolved)
  }
}

function resolvedView(resolved: ResolveInvitationResponse): InviteView {
  const { inviter, relation, state } = resolved

  if (state === 'ACTIVE' && relation !== 'FRIENDS') {
    return { kind: 'offer', inviter, isAccepting: false }
  }

  const message = state === 'ACTIVE' ? PREVIOUS_MESSAGES.FRIENDS : PREVIOUS_MESSAGES[state]

  return { kind: 'previous', inviter, message, isAlert: false }
}

function accepted({ inviter }: AcceptInvitationResponse): InviteResult {
  return {
    badge: { label: 'Друзі', tone: 'accent' },
    title: 'Дружбу підтверджено',
    text: 'Тепер ви бачите бібліотеки одне одного й можете просити книжки.',
    links: [
      { label: 'Переглянути бібліотеку', href: personHref(inviter), tone: 'primary' },
      { label: 'Доступні від друзів', href: CATALOG_HREF, tone: 'secondary' },
    ],
  }
}

function acceptFailed(error: unknown, resolved: ResolveInvitationResponse): InviteView {
  if (error instanceof ApiRequestError && error.status === 410) {
    return {
      kind: 'previous',
      inviter: resolved.inviter,
      message: PREVIOUS_MESSAGES[goneState(error.code)],
      isAlert: false,
    }
  }

  return failed(error, resolved.inviter)
}

function failed(error: unknown, inviter: PublicUser | null): InviteView {
  if (error instanceof ApiRequestError && error.code === 'INVITE_INVALID') {
    return { kind: 'previous', inviter: null, message: PREVIOUS_MESSAGES.INVALID, isAlert: false }
  }

  return { kind: 'previous', inviter, message: describeError(error), isAlert: true }
}

function goneState(code: string): 'EXPIRED' | 'REVOKED' | 'EXHAUSTED' {
  if (code === 'INVITE_REVOKED') return 'REVOKED'
  if (code === 'INVITE_EXHAUSTED') return 'EXHAUSTED'

  return 'EXPIRED'
}
