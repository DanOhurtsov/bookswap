'use client'

import type { ReactNode } from 'react'
import { FormStatus } from '@/components/Form/FormStatus'
import { HistoryEntryLine } from '@/components/HistoryEntryLine'
import { useCopyHistory } from '@/app/lib/use-history'
import { LoginLink, useGuestRedirect } from '@/app/lib/use-login-redirect'
import { useSession } from '@/app/lib/use-session'
import { useCopyOwnership } from '@/features/library/own-book/index.client'
import { toCopyHistoryHead } from '../model/copy-history-head'
import { CopyHistoryHeadCard, CopyHistoryTrailNav } from './CopyHistoryHead'

function Shell({ children }: { children: ReactNode }) {
  return <main className="page canvas-theme copy-history">{children}</main>
}

/**
 * §6.6, canvas «Історія примірника»: every loan of one copy in time.
 *
 * The page hides nothing by itself. When §9 does not allow the names, they never arrive — the answer
 * has no `owner`, no `borrower`, no `loanId`. Filtering here would be a second implementation of the
 * same rules.
 */
export function CopyHistoryScreen({ copyId }: { copyId: string }) {
  const { state: session, reload: reloadSession } = useSession()

  useGuestRedirect(session.status)

  if (session.status === 'loading') {
    return (
      <Shell>
        <p className="status status--pending">Завантажую…</p>
      </Shell>
    )
  }

  // A failed session check is NOT "you are signed out": only `guest` redirects, and showing
  // «Переадресовую…» here would leave the person before a promise that never comes true.
  if (session.status === 'error') {
    return (
      <Shell>
        <FormStatus error={new Error(session.message)} />
        <p className="form__aside">
          <button type="button" onClick={reloadSession}>
            Спробувати ще раз
          </button>{' '}
          · <LoginLink>Увійти</LoginLink>
        </p>
      </Shell>
    )
  }

  if (session.status !== 'authenticated') {
    return (
      <Shell>
        <p className="status status--pending">Потрібен вхід. Переадресовую…</p>
      </Shell>
    )
  }

  // Keyed by the viewer: another account on the same tab is another page, not a change of this one.
  // The previous person's history goes with the old body at once, and the new one reads it again,
  // even for the same copy.
  return (
    <Shell>
      <CopyHistoryBody key={session.user.id} copyId={copyId} />
    </Shell>
  )
}

/**
 * Below the guard: both reads belong to the signed-in person. The history is cut to who asks (§9),
 * and whose copy it is may be asked only of a signed-in person.
 */
function CopyHistoryBody({ copyId }: { copyId: string }) {
  // Side by side, in one mount: neither read waits for the other, and the history never waits for
  // the answer about the owner.
  const history = useCopyHistory(copyId)
  const ownership = useCopyOwnership(copyId)
  const { state } = history

  if (state.status === 'loading') return <p className="status status--pending">Завантажую…</p>

  if (state.status === 'error') return <FormStatus error={new Error(state.message)} />

  const head = toCopyHistoryHead(state.data.copy, ownership)
  const { entries } = state.data

  return (
    <>
      <CopyHistoryTrailNav trail={head.trail} />
      <CopyHistoryHeadCard head={head} />

      {entries.length === 0 ? (
        <p className="empty">Цей примірник ще нікуди не їздив.</p>
      ) : (
        <ul className="copies">
          {entries.map((entry, index) => (
            // An anonymous entry has no `loanId` on purpose (§6.6): by it two slices of someone
            // else's history would glue into one person. So its key is its place in the list the
            // server has already ordered.
            <HistoryEntryLine
              key={entry.names ? entry.loanId : `anon-${String(index)}`}
              entry={entry}
            />
          ))}
        </ul>
      )}
    </>
  )
}
