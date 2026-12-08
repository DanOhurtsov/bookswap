'use client'

import { useState, type ReactNode } from 'react'
import { FormStatus } from '@/components/Form/FormStatus'
import { useCopyHistory } from '@/app/lib/use-history'
import { LoginLink, useGuestRedirect } from '@/app/lib/use-login-redirect'
import { useSession } from '@/app/lib/use-session'
import { useCopyOwnership } from '@/features/library/own-book/index.client'
import { today } from '../model/calendar'
import type { HistoryFilter } from '../model/copy-history-events'
import { toCopyHistoryView } from '../model/copy-history-view'
import { CopyHistoryHeadCard, CopyHistoryTrailNav } from './CopyHistoryHead'
import { CopyHistoryFilterChips, CopyHistoryStats } from './CopyHistorySummary'
import { CopyHistoryTimeline } from './CopyHistoryTimeline'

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
      <CopyHistoryBody key={session.user.id} copyId={copyId} viewerId={session.user.id} />
    </Shell>
  )
}

type CopyHistoryBodyProps = {
  copyId: string
  viewerId: string
}

/**
 * Below the guard: both reads belong to the signed-in person. The history is cut to who asks (§9),
 * and whose copy it is may be asked only of a signed-in person. The filter lives here, above the
 * history's states, so reading the history again does not reset it.
 */
function CopyHistoryBody({ copyId, viewerId }: CopyHistoryBodyProps) {
  // Side by side, in one mount: neither read waits for the other, and the history never waits for
  // the answer about the owner.
  const history = useCopyHistory(copyId)
  const ownership = useCopyOwnership(copyId)
  const [filter, setFilter] = useState<HistoryFilter>('all')
  const { state } = history

  if (state.status === 'loading') return <p className="status status--pending">Завантажую…</p>

  if (state.status === 'error') return <FormStatus error={new Error(state.message)} />

  const view = toCopyHistoryView(state.data, { ownership, filter, today: today(), viewerId })

  return (
    <>
      <CopyHistoryTrailNav trail={view.head.trail} />
      <CopyHistoryHeadCard head={view.head} />
      <CopyHistoryStats stats={view.stats} />
      <CopyHistoryFilterChips filter={filter} onFilter={setFilter} />

      {view.isEmpty && <p className="empty">Цей примірник ще нікуди не їздив.</p>}
      {view.isFilteredOut && (
        <p className="copy-history-note">
          Книжку ще не передавали. Запити й записи — в «Усіх подіях».
        </p>
      )}
      <CopyHistoryTimeline years={view.years} />
    </>
  )
}
