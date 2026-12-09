'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useSession, type SessionState } from '@/app/lib/use-session'
import {
  clearStashedInviteToken,
  readStashedInviteToken,
  stashInviteToken,
  tokenFromHash,
} from '../model/invite-token'
import { useInviteAcceptance } from '../model/use-invite-acceptance'
import {
  InviteNoticeCard,
  InviteOffer,
  InvitePreviousCard,
  InviteResultCard,
  InviteSkeleton,
} from './InviteCards'

/** Read once, in the browser: the fragment first, then what a guest stashed before signing in. */
function readInviteToken(): string | undefined {
  if (typeof window === 'undefined') return undefined

  return tokenFromHash(window.location.hash) ?? readStashedInviteToken()
}

/**
 * `/invite#<token>` (canvas «Invite Page upd»): shows who invited you and waits for an explicit
 * «Прийняти дружбу». A friendship is never created without that click. The raw token is only ever
 * held in memory (and, for a guest, in sessionStorage until login). It is held here, above the modes:
 * whatever happens to the session, the invitation the person opened stays the same.
 */
export function InviteAcceptance() {
  const { state: session } = useSession()
  const [token] = useState(readInviteToken)

  return (
    <main className="page canvas-theme invite-page">
      <h1 className="invite-page__title">Запрошення до BookSwap</h1>
      <div className="invite-page__body">
        <InviteMode session={session} token={token} />
      </div>
    </main>
  )
}

type InviteModeProps = {
  session: SessionState
  token: string | undefined
}

function InviteMode({ session, token }: InviteModeProps) {
  // The server renders this too, without the fragment: nothing is told before the session is known.
  if (session.status === 'loading') return <InviteSkeleton />

  if (token === undefined) {
    return (
      <InvitePreviousCard
        inviter={null}
        message="У адресі немає запрошення. Відкрийте посилання, яке вам надіслали, ще раз."
        isAlert={false}
      />
    )
  }

  if (session.status === 'error') {
    return <InvitePreviousCard inviter={null} message={session.message} isAlert />
  }

  if (session.status === 'guest') return <InviteGuestRedirect token={token} />

  // Keyed by the viewer: another account in this tab is another page. What the previous one learnt
  // goes with the old body, and an answer that arrives for it lands nowhere.
  return <InviteFlow key={session.user.id} viewerId={session.user.id} token={token} />
}

function InviteGuestRedirect({ token }: { token: string }) {
  const router = useRouter()

  useEffect(() => {
    stashInviteToken(token)
    router.replace('/login?returnTo=/invite')
  }, [token, router])

  return <InviteSkeleton />
}

type InviteFlowProps = {
  viewerId: string
  token: string
}

/** Below the guard: resolving and accepting both belong to the signed-in person. */
function InviteFlow({ viewerId, token }: InviteFlowProps) {
  const { view, accept, decline } = useInviteAcceptance(viewerId, token)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const isFocusExpected = useRef(false)

  useEffect(() => {
    // Consumed: from here on the token lives in memory only.
    clearStashedInviteToken()
    window.history.replaceState(null, '', window.location.pathname)
  }, [])

  // The clicked button goes away or waits: once the answer is drawn, the focus moves to its title,
  // which also reads it out.
  const isWaiting = view.kind === 'checking' || (view.kind === 'offer' && view.isAccepting)

  useEffect(() => {
    if (!isFocusExpected.current || isWaiting) return

    isFocusExpected.current = false
    headingRef.current?.focus()
  })

  function afterClick(action: () => void): () => void {
    return () => {
      isFocusExpected.current = true
      action()
    }
  }

  switch (view.kind) {
    case 'checking':
      return <InviteSkeleton />
    case 'offer':
      return (
        <InviteOffer
          inviter={view.inviter}
          isAccepting={view.isAccepting}
          onAccept={afterClick(accept)}
          onDecline={afterClick(decline)}
          headingRef={headingRef}
        />
      )
    case 'result':
      return (
        <InviteResultCard inviter={view.inviter} result={view.result} headingRef={headingRef} />
      )
    case 'notice':
      return <InviteNoticeCard notice={view.notice} headingRef={headingRef} />
    case 'previous':
      return (
        <InvitePreviousCard inviter={view.inviter} message={view.message} isAlert={view.isAlert} />
      )
  }
}
