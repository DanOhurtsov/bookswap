import {
  INVITATION_TTL_DAYS,
  type AcceptInvitationResponse,
  type PublicUser,
  type ResolveInvitationResponse,
} from '@bookswap/shared'
import { ApiRequestError, describeError } from '@/app/lib/api'
import { personHref } from '@/app/lib/person-href'
import { loginHref, returnToQuery } from '@/app/lib/return-to'

export type InviteLink = {
  label: string
  href: string
  tone: 'primary' | 'secondary'
  /** Takes the place of this page in the history: the address it leaves may still hold the token. */
  replace?: true
}

export type InviteBadge = { label: string; tone: 'accent' | 'neutral' }

/** What became of the invitation, drawn on the inviter's card. */
export type InviteResult = {
  badge: InviteBadge | null
  title: string
  text: string
  links: readonly InviteLink[]
}

/** A card without the inviter: what the page knows instead, and where to go from here. */
export type InviteNotice = {
  icon: 'declined' | 'alert' | 'link' | 'mail'
  tone: 'neutral' | 'danger' | 'accent'
  title: string
  text: string
  links: readonly InviteLink[]
  /** The label of the button that asks again; `null` where asking again cannot help. */
  retryLabel: string | null
  /** A failure is announced as it appears; any other notice is read when the focus reaches it. */
  isAlert: boolean
}

export type InviteView =
  | { kind: 'checking' }
  | { kind: 'offer'; inviter: PublicUser; isAccepting: boolean }
  | { kind: 'result'; inviter: PublicUser; result: InviteResult }
  /** `message`: the server's or the browser's own words under a failure. */
  | { kind: 'notice'; notice: InviteNotice; message: string | null }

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
const HOME_HREF = '/'
/**
 * Where signing in comes back to: the bare page, never the token (`safeReturnTo` refuses anything
 * else of `/invite`). The token waits in sessionStorage meanwhile.
 */
const INVITE_PATH = '/invite'
const PEOPLE_SEARCH_HREF = '/friends/search'
/** The invitations live on «Знайти друзів» of `/friends` (`InviteManager`). */
const INVITATIONS_HREF = '/friends?tab=find'

const TO_FRIENDS: InviteLink = { label: 'До друзів', href: FRIENDS_HREF, tone: 'secondary' }
const FIND_PERSON: InviteLink = {
  label: 'Знайти в пошуку',
  href: PEOPLE_SEARCH_HREF,
  tone: 'primary',
}

const FRIENDS_BADGE: InviteBadge = { label: 'Друзі', tone: 'accent' }
const INVALID_BADGE: InviteBadge = { label: 'Недійсне', tone: 'neutral' }

const DECLINED: InviteNotice = {
  icon: 'declined',
  tone: 'neutral',
  title: 'Дружбу не створено',
  text: 'Поки запрошення чинне, посилання можна відкрити ще раз і прийняти пізніше.',
  links: [TO_FRIENDS],
  retryLabel: null,
  isAlert: false,
}

const INVALID: InviteNotice = {
  icon: 'alert',
  tone: 'neutral',
  title: 'Запрошення недійсне',
  text: 'Посилання пошкоджене або не існує. Перевірте, чи скопіювали його повністю, або попросіть надіслати нове.',
  links: [TO_FRIENDS],
  retryLabel: null,
  isAlert: false,
}

/** A guest is asked, not sent away: both ways back come here, to the bare `/invite`. */
export const GUEST: InviteNotice = {
  icon: 'mail',
  tone: 'accent',
  title: 'Увійдіть, щоб прийняти запрошення',
  text: 'Ми збережемо запрошення й повернемо вас сюди після входу чи реєстрації.',
  links: [
    { label: 'Увійти', href: loginHref(INVITE_PATH), tone: 'primary', replace: true },
    {
      label: 'Створити акаунт',
      href: `/register${returnToQuery(INVITE_PATH)}`,
      tone: 'secondary',
      replace: true,
    },
  ],
  retryLabel: null,
  isAlert: false,
}

export const NO_TOKEN: InviteNotice = {
  icon: 'link',
  tone: 'neutral',
  title: 'У посиланні немає запрошення',
  text: 'Відкрийте посилання з листа чи повідомлення ще раз — повністю, разом з усім після «#».',
  links: [{ label: 'На головну', href: HOME_HREF, tone: 'secondary' }],
  retryLabel: null,
  isAlert: false,
}

/** A failed session check is not "signed out": the retry asks the session again. */
export const SESSION_FAILED: InviteNotice = {
  icon: 'alert',
  tone: 'danger',
  title: 'Не вдалося перевірити вхід',
  text: 'Перевірте з’єднання і спробуйте ще раз. Запрошення збережене.',
  links: [],
  retryLabel: 'Спробувати ще раз',
  isAlert: true,
}

const CHECK_FAILED: InviteNotice = {
  icon: 'alert',
  tone: 'danger',
  title: 'Не вдалося перевірити запрошення',
  text: 'Перевірте з’єднання й спробуйте ще раз. Запрошення збережене.',
  links: [],
  retryLabel: 'Спробувати ще раз',
  isAlert: true,
}

/** No answer came: the friendship may exist already. The retry finds out before anything else. */
const ACCEPT_UNKNOWN: InviteNotice = {
  icon: 'alert',
  tone: 'danger',
  title: 'Не вдалося дізнатися, чи прийнято запрошення',
  text: 'Зв’язок обірвався до відповіді, тож дружба могла й з’явитися. Перевірте ще раз: спершу ми дізнаємося, що змінилося.',
  links: [],
  retryLabel: 'Перевірити ще раз',
  isAlert: true,
}

/** The server said no: nothing was created. The retry still looks at the invitation first. */
const ACCEPT_FAILED: InviteNotice = {
  icon: 'alert',
  tone: 'danger',
  title: 'Не вдалося прийняти запрошення',
  text: 'Дружбу не створено. Перевірте запрошення ще раз і, якщо воно чинне, прийміть знову.',
  links: [],
  retryLabel: 'Перевірити ще раз',
  isAlert: true,
}

type ResultKey =
  | 'accepted'
  | 'friends'
  | 'alreadyAccepted'
  | 'acceptedNotFriends'
  | 'expired'
  | 'revoked'
  | 'exhausted'
  | 'self'

/** The one decision of `/invite`: which card the facts draw. */
export function toInviteView({ resolve, accept, isDeclined }: InviteFacts): InviteView {
  if (isDeclined) return notice(DECLINED)
  if (resolve.status === 'checking') return { kind: 'checking' }
  if (resolve.status === 'failed') return resolveFailed(resolve.error)

  const { resolved } = resolve

  switch (accept.status) {
    case 'idle':
      return resolvedView(resolved)
    case 'accepting':
      return { kind: 'offer', inviter: resolved.inviter, isAccepting: true }
    case 'accepted':
      return acceptedView(accept.answer)
    case 'failed':
      return acceptFailed(accept.error, resolved)
  }
}

/**
 * Only `relation` says whether the two are friends now. `ALREADY_ACCEPTED` says this person accepted
 * the invitation once: the friendship may have ended since, and the card must not claim it.
 */
function resolvedView({ state, relation, inviter }: ResolveInvitationResponse): InviteView {
  const isFriends = relation === 'FRIENDS'

  switch (state) {
    case 'ACTIVE':
      return isFriends ? result('friends', inviter) : { kind: 'offer', inviter, isAccepting: false }
    case 'ALREADY_ACCEPTED':
      return result(isFriends ? 'alreadyAccepted' : 'acceptedNotFriends', inviter)
    case 'EXPIRED':
      return result('expired', inviter)
    case 'REVOKED':
      return result('revoked', inviter)
    case 'EXHAUSTED':
      return result('exhausted', inviter)
    case 'SELF':
      return result('self', inviter)
  }
}

/** An accept of an invitation accepted before answers the relation as it is now, too. */
function acceptedView({ relation, inviter }: AcceptInvitationResponse): InviteView {
  return result(relation === 'FRIENDS' ? 'accepted' : 'acceptedNotFriends', inviter)
}

function resolveFailed(error: unknown): InviteView {
  if (isInvalid(error)) return notice(INVALID)

  return notice(CHECK_FAILED, describeError(error))
}

function acceptFailed(error: unknown, resolved: ResolveInvitationResponse): InviteView {
  if (isInvalid(error)) return notice(INVALID)

  if (error instanceof ApiRequestError && error.status === 410) {
    return result(goneResult(error.code), resolved.inviter)
  }

  return notice(isOutcomeUnknown(error) ? ACCEPT_UNKNOWN : ACCEPT_FAILED, describeError(error))
}

/**
 * Without an answer from the API — the connection broke, or the server failed while answering — the
 * request may have been carried out all the same.
 */
function isOutcomeUnknown(error: unknown): boolean {
  return !(error instanceof ApiRequestError) || error.status >= 500
}

// A block on either side answers the same as an unknown token: the page never tells them apart.
function isInvalid(error: unknown): boolean {
  return error instanceof ApiRequestError && error.code === 'INVITE_INVALID'
}

function goneResult(code: string): 'expired' | 'revoked' | 'exhausted' {
  if (code === 'INVITE_REVOKED') return 'revoked'
  if (code === 'INVITE_EXHAUSTED') return 'exhausted'

  return 'expired'
}

function notice(shown: InviteNotice, message: string | null = null): InviteView {
  return { kind: 'notice', notice: shown, message: message === '' ? null : message }
}

function result(key: ResultKey, inviter: PublicUser): InviteView {
  return { kind: 'result', inviter, result: resultFor(key, inviter) }
}

function resultFor(key: ResultKey, inviter: PublicUser): InviteResult {
  const library = personHref(inviter)

  switch (key) {
    case 'accepted':
      return {
        badge: FRIENDS_BADGE,
        title: 'Дружбу підтверджено',
        text: 'Тепер ви бачите бібліотеки одне одного й можете просити книжки.',
        links: [
          { label: 'Переглянути бібліотеку', href: library, tone: 'primary' },
          { label: 'Доступні від друзів', href: CATALOG_HREF, tone: 'secondary' },
        ],
      }
    case 'friends':
      return {
        badge: FRIENDS_BADGE,
        title: 'Ви вже друзі',
        text: 'Запрошення не знадобилося — ви й так бачите бібліотеки одне одного.',
        links: [{ label: 'Відкрити бібліотеку', href: library, tone: 'primary' }, TO_FRIENDS],
      }
    case 'alreadyAccepted':
      return {
        badge: FRIENDS_BADGE,
        title: 'Ви вже прийняли це запрошення',
        text: 'Дружба вже є — повторно приймати не потрібно.',
        links: [{ label: 'Відкрити бібліотеку', href: library, tone: 'primary' }],
      }
    case 'acceptedNotFriends':
      return {
        badge: null,
        title: 'Запрошення вже прийнято',
        text: 'Зараз ви не друзі, а повторно це запрошення дружбу не створить. Щоб знову бачити бібліотеки одне одного, додайте людину в друзі з її профілю.',
        links: [{ label: 'Відкрити профіль', href: library, tone: 'primary' }, TO_FRIENDS],
      }
    case 'expired':
      return {
        badge: INVALID_BADGE,
        title: 'Строк дії запрошення минув',
        text: `Запрошення діє ${String(INVITATION_TTL_DAYS)} днів. Попросіть надіслати нове або знайдіть людину в пошуку.`,
        links: [FIND_PERSON, TO_FRIENDS],
      }
    case 'revoked':
      return {
        badge: INVALID_BADGE,
        title: 'Запрошення відкликано',
        text: 'Його більше не можна прийняти. Якщо це помилка, попросіть надіслати нове.',
        links: [{ ...TO_FRIENDS, tone: 'primary' }],
      }
    case 'exhausted':
      return {
        badge: INVALID_BADGE,
        title: 'Запрошення вже використано',
        text: 'За ним уже зареєструвалися. Попросіть нове запрошення або знайдіть людину в пошуку.',
        links: [FIND_PERSON],
      }
    case 'self':
      return {
        badge: { label: 'Ви', tone: 'accent' },
        title: 'Це ваше запрошення',
        text: 'Поділіться ним з другом. Усі ваші запрошення — на сторінці «Друзі», у «Знайти друзів»: там їх видно й можна відкликати.',
        links: [{ label: 'До запрошень', href: INVITATIONS_HREF, tone: 'primary' }],
      }
  }
}
