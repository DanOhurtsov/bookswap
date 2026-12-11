'use client'

import { useEffect, useRef, useState } from 'react'
import { useSession, type SessionState } from '@/app/lib/use-session'
import {
  clearStashedInviteToken,
  readStashedInviteToken,
  stashInviteToken,
  tokenFromHash,
} from '../model/invite-token'
import { GUEST, NO_TOKEN, SESSION_FAILED } from '../model/invite-view'
import { useInviteAcceptance } from '../model/use-invite-acceptance'
import { InviteNoticeCard, InviteOffer, InviteResultCard, InviteSkeleton } from './InviteCards'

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
  const { state: session, reload } = useSession()
  const [token] = useState(readInviteToken)

  return (
    <main className="page canvas-theme invite-page">
      <h1 className="invite-page__title">Запрошення до BookSwap</h1>
      <div className="invite-page__body">
        <InviteMode session={session} token={token} onRetrySession={reload} />
      </div>
    </main>
  )
}

type InviteModeProps = {
  session: SessionState
  token: string | undefined
  onRetrySession: () => void
}

function InviteMode({ session, token, onRetrySession }: InviteModeProps) {
  // The server renders this too, without the fragment: nothing is told before the session is known.
  if (session.status === 'loading') return <InviteSkeleton />
  if (token === undefined) return <InviteNoticeCard notice={NO_TOKEN} />

  // A failed session check is not "signed out": the retry asks the session again, the token is kept.
  if (session.status === 'error') {
    return (
      <InviteNoticeCard
        notice={SESSION_FAILED}
        message={session.message}
        onRetry={onRetrySession}
      />
    )
  }

  if (session.status === 'guest') return <InviteGuest token={token} />

  // Keyed by the viewer: another account in this tab is another page. What the previous one learnt
  // goes with the old body, and an answer that arrives for it lands nowhere.
  return <InviteFlow key={session.user.id} viewerId={session.user.id} token={token} />
}

/**
 * Canvas «15 · guest»: asked to sign in instead of sent away silently. Neither resolve nor accept
 * is sent — both need a session. The token is stashed as soon as this is shown, so whichever way
 * the guest comes back after signing in, the bare `/invite` finds it.
 */
function InviteGuest({ token }: { token: string }) {
  useEffect(() => {
    stashInviteToken(token)
  }, [token])

  return <InviteNoticeCard notice={GUEST} />
}

type InviteFlowProps = {
  viewerId: string
  token: string
}

/** Below the guard: resolving and accepting both belong to the signed-in person. */
function InviteFlow({ viewerId, token }: InviteFlowProps) {
  const { view, accept, decline, retry } = useInviteAcceptance(viewerId, token)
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
      return (
        <InviteNoticeCard
          notice={view.notice}
          message={view.message}
          onRetry={afterClick(retry)}
          headingRef={headingRef}
        />
      )
  }
}
