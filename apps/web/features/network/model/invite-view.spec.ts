import type { ResolveInvitationResponse } from '@bookswap/shared'
import { ApiRequestError } from '@/app/lib/api'
import { toInviteView, type AcceptFacts, type InviteFacts, type ResolveFacts } from './invite-view'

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
      },
    })
  })

  it('a 410 on accept keeps the inviter and says why it is gone', () => {
    const accept: AcceptFacts = { status: 'failed', error: apiError('INVITE_REVOKED', 410) }

    expect(toInviteView(facts({ accept }))).toMatchObject({
      inviter,
      message: 'Запрошувач відкликав це запрошення.',
    })
  })
})
