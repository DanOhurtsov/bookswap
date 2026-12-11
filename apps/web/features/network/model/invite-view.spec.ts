import type { ResolveInvitationResponse } from '@bookswap/shared'
import { ApiRequestError } from '@/app/lib/api'
import {
  GUEST,
  toInviteView,
  type AcceptFacts,
  type InviteFacts,
  type ResolveFacts,
} from './invite-view'

const inviter = { id: 'inv-1', displayName: 'Марта', handle: 'marta', avatarUrl: null }

function resolved(over: Partial<ResolveInvitationResponse> = {}): ResolveInvitationResponse {
  return { state: 'ACTIVE', inviter, relation: 'NONE', ...over }
}

const ready = (over: Partial<ResolveInvitationResponse> = {}): ResolveFacts => ({
  status: 'ready',
  resolved: resolved(over),
})

function facts(over: Partial<InviteFacts> = {}): InviteFacts {
  return { resolve: ready(), accept: { status: 'idle' }, isDeclined: false, ...over }
}

const apiError = (code: string, status: number) =>
  new ApiRequestError(status, { code, message: code } as never)

describe('toInviteView', () => {
  it('draws the check until the invitation is known', () => {
    expect(toInviteView(facts({ resolve: { status: 'checking' } }))).toEqual({ kind: 'checking' })
  })

  it('offers the friendship for an active invitation from a stranger', () => {
    expect(toInviteView(facts())).toEqual({ kind: 'offer', inviter, isAccepting: false })
  })

  it.each(['REQUEST_SENT', 'REQUEST_RECEIVED'] as const)(
    'offers it as well while a request is pending (%s): accepting settles the pair',
    (relation) => {
      expect(toInviteView(facts({ resolve: ready({ relation }) }))).toMatchObject({
        kind: 'offer',
      })
    },
  )

  it('keeps the offer on screen, locked, while the answer to «Прийняти дружбу» is on its way', () => {
    expect(toInviteView(facts({ accept: { status: 'accepting' } }))).toEqual({
      kind: 'offer',
      inviter,
      isAccepting: true,
    })
  })

  it('confirms the friendship with links to the inviter library and the catalog', () => {
    const accept: AcceptFacts = { status: 'accepted', answer: { relation: 'FRIENDS', inviter } }

    expect(toInviteView(facts({ accept }))).toEqual({
      kind: 'result',
      inviter,
      result: {
        badge: { label: 'Друзі', tone: 'accent' },
        title: 'Дружбу підтверджено',
        text: 'Тепер ви бачите бібліотеки одне одного й можете просити книжки.',
        links: [
          { label: 'Переглянути бібліотеку', href: '/u/marta', tone: 'primary' },
          { label: 'Доступні від друзів', href: '/catalog', tone: 'secondary' },
        ],
      },
    })
  })

  it('«Не зараз» says no friendship was created and leads back to the friends', () => {
    expect(toInviteView(facts({ isDeclined: true }))).toEqual({
      kind: 'notice',
      notice: {
        icon: 'declined',
        tone: 'neutral',
        title: 'Дружбу не створено',
        text: 'Поки запрошення чинне, посилання можна відкрити ще раз і прийняти пізніше.',
        links: [{ label: 'До друзів', href: '/friends', tone: 'secondary' }],
        retryLabel: null,
        isAlert: false,
      },
      message: null,
    })
  })
})

/** The result card a view draws, or `undefined` for anything else. */
function resultOf(view: ReturnType<typeof toInviteView>) {
  return view.kind === 'result' ? view.result : undefined
}

function noticeOf(view: ReturnType<typeof toInviteView>) {
  return view.kind === 'notice' ? view : undefined
}

describe('toInviteView: friends now vs an invitation accepted once', () => {
  it('«Ви вже друзі» for an active invitation between friends: nothing to accept', () => {
    const view = toInviteView(facts({ resolve: ready({ relation: 'FRIENDS' }) }))

    expect(view).toMatchObject({ kind: 'result', inviter })
    expect(resultOf(view)).toEqual({
      badge: { label: 'Друзі', tone: 'accent' },
      title: 'Ви вже друзі',
      text: 'Запрошення не знадобилося — ви й так бачите бібліотеки одне одного.',
      links: [
        { label: 'Відкрити бібліотеку', href: '/u/marta', tone: 'primary' },
        { label: 'До друзів', href: '/friends', tone: 'secondary' },
      ],
    })
  })

  it('an invitation accepted once, still friends: «Дружба вже є» with the library', () => {
    const view = toInviteView(
      facts({ resolve: ready({ state: 'ALREADY_ACCEPTED', relation: 'FRIENDS' }) }),
    )

    expect(resultOf(view)).toEqual({
      badge: { label: 'Друзі', tone: 'accent' },
      title: 'Ви вже прийняли це запрошення',
      text: 'Дружба вже є — повторно приймати не потрібно.',
      links: [{ label: 'Відкрити бібліотеку', href: '/u/marta', tone: 'primary' }],
    })
  })

  it.each(['NONE', 'REQUEST_SENT', 'REQUEST_RECEIVED'] as const)(
    'an invitation accepted once is not a friendship now (%s): no «Друзі», no claim of one',
    (relation) => {
      const result = resultOf(
        toInviteView(facts({ resolve: ready({ state: 'ALREADY_ACCEPTED', relation }) })),
      )

      expect(result).toEqual({
        badge: null,
        title: 'Запрошення вже прийнято',
        text: 'Зараз ви не друзі, а повторно це запрошення дружбу не створить. Щоб знову бачити бібліотеки одне одного, додайте людину в друзі з її профілю.',
        links: [
          { label: 'Відкрити профіль', href: '/u/marta', tone: 'primary' },
          { label: 'До друзів', href: '/friends', tone: 'secondary' },
        ],
      })
    },
  )

  it('an accept answered without a friendship is not a success', () => {
    const accept: AcceptFacts = { status: 'accepted', answer: { relation: 'NONE', inviter } }

    expect(resultOf(toInviteView(facts({ accept })))).toMatchObject({
      badge: null,
      title: 'Запрошення вже прийнято',
    })
  })
})

describe('toInviteView: an invitation that can no longer be accepted', () => {
  it.each([
    [
      'EXPIRED',
      'Строк дії запрошення минув',
      'Запрошення діє 14 днів. Попросіть надіслати нове або знайдіть людину в пошуку.',
      [
        { label: 'Знайти в пошуку', href: '/friends/search', tone: 'primary' },
        { label: 'До друзів', href: '/friends', tone: 'secondary' },
      ],
    ],
    [
      'REVOKED',
      'Запрошення відкликано',
      'Його більше не можна прийняти. Якщо це помилка, попросіть надіслати нове.',
      [{ label: 'До друзів', href: '/friends', tone: 'primary' }],
    ],
    [
      'EXHAUSTED',
      'Запрошення вже використано',
      'За ним уже зареєструвалися. Попросіть нове запрошення або знайдіть людину в пошуку.',
      [{ label: 'Знайти в пошуку', href: '/friends/search', tone: 'primary' }],
    ],
  ] as const)('%s: «Недійсне», why, and where to go', (state, title, text, links) => {
    expect(resultOf(toInviteView(facts({ resolve: ready({ state }) })))).toEqual({
      badge: { label: 'Недійсне', tone: 'neutral' },
      title,
      text,
      links,
    })
  })

  it('SELF: «Це ваше запрошення» leads to the invitations on «Знайти друзів»', () => {
    expect(resultOf(toInviteView(facts({ resolve: ready({ state: 'SELF' }) })))).toMatchObject({
      badge: { label: 'Ви', tone: 'accent' },
      title: 'Це ваше запрошення',
      links: [{ label: 'До запрошень', href: '/friends?tab=find', tone: 'primary' }],
    })
  })

  it.each([
    ['INVITE_EXPIRED', 'Строк дії запрошення минув'],
    ['INVITE_REVOKED', 'Запрошення відкликано'],
    ['INVITE_EXHAUSTED', 'Запрошення вже використано'],
  ])('a 410 %s on accept keeps the inviter and says why it is gone', (code, title) => {
    const accept: AcceptFacts = { status: 'failed', error: apiError(code, 410) }
    const view = toInviteView(facts({ accept }))

    expect(view).toMatchObject({ kind: 'result', inviter })
    expect(resultOf(view)?.title).toBe(title)
  })
})

describe('toInviteView: failures', () => {
  it.each<[string, ResolveFacts | null, AcceptFacts]>([
    ['resolve', { status: 'failed', error: apiError('INVITE_INVALID', 404) }, { status: 'idle' }],
    ['accept', null, { status: 'failed', error: apiError('INVITE_INVALID', 404) }],
  ])(
    'INVITE_INVALID from %s: «Запрошення недійсне», nothing to retry',
    (_step, resolve, accept) => {
      const notice = noticeOf(toInviteView(facts({ resolve: resolve ?? ready(), accept })))

      expect(notice).toEqual({
        kind: 'notice',
        notice: {
          icon: 'alert',
          tone: 'neutral',
          title: 'Запрошення недійсне',
          text: 'Посилання пошкоджене або не існує. Перевірте, чи скопіювали його повністю, або попросіть надіслати нове.',
          links: [{ label: 'До друзів', href: '/friends', tone: 'secondary' }],
          retryLabel: null,
          isAlert: false,
        },
        message: null,
      })
    },
  )

  it('a check that failed offers «Спробувати ще раз» and keeps the reason', () => {
    const view = toInviteView(
      facts({ resolve: { status: 'failed', error: new TypeError('Failed to fetch') } }),
    )

    expect(noticeOf(view)).toMatchObject({
      notice: {
        tone: 'danger',
        title: 'Не вдалося перевірити запрошення',
        retryLabel: 'Спробувати ще раз',
        isAlert: true,
      },
      message: expect.stringContaining('Не вдалося звʼязатися з API') as unknown,
    })
  })

  it.each([
    ['the connection broke', new TypeError('Failed to fetch')],
    ['the server failed', apiError('INTERNAL_ERROR', 500)],
  ])(
    'accept without an answer (%s): the outcome is unknown, so it checks first',
    (_case, error) => {
      const view = toInviteView(facts({ accept: { status: 'failed', error } }))

      expect(noticeOf(view)?.notice).toMatchObject({
        title: 'Не вдалося дізнатися, чи прийнято запрошення',
        retryLabel: 'Перевірити ще раз',
        isAlert: true,
      })
    },
  )

  it('accept refused by the server: nothing was created, and the retry checks first', () => {
    const view = toInviteView(
      facts({ accept: { status: 'failed', error: apiError('TOO_MANY_REQUESTS', 429) } }),
    )

    expect(noticeOf(view)).toMatchObject({
      notice: { title: 'Не вдалося прийняти запрошення', retryLabel: 'Перевірити ще раз' },
      message: 'TOO_MANY_REQUESTS',
    })
  })

  it('a cancelled request has no words of its own to show', () => {
    const aborted = Object.assign(new Error('aborted'), { name: 'AbortError' })

    expect(
      noticeOf(toInviteView(facts({ resolve: { status: 'failed', error: aborted } })))?.message,
    ).toBeNull()
  })
})

describe('GUEST', () => {
  it('signs in or registers back to the bare /invite, in place of the address that held the token', () => {
    expect(GUEST).toMatchObject({
      icon: 'mail',
      tone: 'accent',
      title: 'Увійдіть, щоб прийняти запрошення',
      links: [
        { label: 'Увійти', href: '/login?returnTo=%2Finvite', tone: 'primary', replace: true },
        {
          label: 'Створити акаунт',
          href: '/register?returnTo=%2Finvite',
          tone: 'secondary',
          replace: true,
        },
      ],
      retryLabel: null,
    })
  })
})
