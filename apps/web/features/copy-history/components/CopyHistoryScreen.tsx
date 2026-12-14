'use client'

import { useRef, useState, type ReactNode } from 'react'
import { useCopyHistory } from '@/app/lib/use-history'
import { LoginLink, useGuestRedirect } from '@/app/lib/use-login-redirect'
import { useSession } from '@/app/lib/use-session'
import { useCopyOwnership } from '@/features/library/own-book/index.client'
import { today } from '../model/calendar'
import type { HistoryFilter } from '../model/copy-history-events'
import {
  toCopyHistoryView,
  toHistoryFailure,
  type CopyHistoryView,
} from '../model/copy-history-view'
import { CopyHistoryHeadCard, CopyHistoryTrailNav } from './CopyHistoryHead'
import { CopyHistoryEmpty, CopyHistoryFailure, CopyHistorySkeleton } from './CopyHistoryStates'
import { CopyHistoryFilterChips, CopyHistoryStats } from './CopyHistorySummary'
import { CopyHistoryTimeline } from './CopyHistoryTimeline'

function Shell({ children }: { children: ReactNode }) {
  return <main className="page page--content canvas-theme copy-history">{children}</main>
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
        <CopyHistoryTrailNav trail={null} />
        <CopyHistoryHeadCard head={null} isLoading />
        <CopyHistorySkeleton />
      </Shell>
    )
  }

  // A failed session check is NOT "you are signed out": only `guest` redirects, and showing
  // «Переадресовую…» here would leave the person before a promise that never comes true. So the
  // retry asks the session again, not the history.
  if (session.status === 'error') {
    return (
      <Shell>
        <CopyHistoryTrailNav trail={null} />
        <CopyHistoryHeadCard head={null} isLoading={false} />
        <CopyHistoryFailure
          title="Не вдалося перевірити вхід"
          text="Перевірте з’єднання і спробуйте ще раз."
          message={session.message}
          actions={
            <>
              <button
                type="button"
                data-ui="button"
                className="library-button"
                onClick={reloadSession}
              >
                Спробувати ще раз
              </button>
              <LoginLink className="copy-history-failure__link">Увійти</LoginLink>
            </>
          }
        />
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
  const headingRef = useRef<HTMLHeadingElement>(null)
  const { state } = history
  const view =
    state.status === 'ready'
      ? toCopyHistoryView(state.data, { ownership, filter, today: today(), viewerId })
      : null

  // The button goes away with the failure: the focus goes to the page's name, not to the body.
  const retry = () => {
    void history.reload().then(() => {
      headingRef.current?.focus()
    })
  }

  return (
    <>
      <CopyHistoryTrailNav trail={view?.head.trail ?? null} />
      <CopyHistoryHeadCard
        head={view?.head ?? null}
        isLoading={state.status === 'loading'}
        headingRef={headingRef}
      />
      {state.status === 'loading' && <CopyHistorySkeleton />}
      {state.status === 'error' && (
        <HistoryLoadFailure httpStatus={state.httpStatus} message={state.message} onRetry={retry} />
      )}
      {view !== null && <CopyHistoryEvents view={view} filter={filter} onFilter={setFilter} />}
    </>
  )
}

type HistoryLoadFailureProps = {
  httpStatus: number | undefined
  message: string
  onRetry: () => void
}

/** 403 and 404 are the server's answer and stay as they are; anything else may be asked again. */
function HistoryLoadFailure({ httpStatus, message, onRetry }: HistoryLoadFailureProps) {
  const failure = toHistoryFailure(httpStatus)

  return (
    <CopyHistoryFailure
      title={failure.title}
      text={failure.text}
      message={failure.showsMessage ? message : null}
      actions={
        failure.canRetry ? (
          <button type="button" data-ui="button" className="library-button" onClick={onRetry}>
            Спробувати ще раз
          </button>
        ) : null
      }
    />
  )
}

type CopyHistoryEventsProps = {
  view: CopyHistoryView
  filter: HistoryFilter
  onFilter: (filter: HistoryFilter) => void
}

/** The summary over everything, the filter, then the events it lets through — or why there are none. */
function CopyHistoryEvents({ view, filter, onFilter }: CopyHistoryEventsProps) {
  return (
    <>
      <CopyHistoryStats stats={view.stats} />
      <CopyHistoryFilterChips filter={filter} onFilter={onFilter} />
      <p className="sr-only" aria-live="polite">
        {view.shownLabel}
      </p>
      {view.isEmpty && <CopyHistoryEmpty />}
      {view.isFilteredOut && (
        <p className="copy-history-note">
          Книжку ще не передавали. Запити й записи — в «Усіх подіях».
        </p>
      )}
      <CopyHistoryTimeline years={view.years} />
    </>
  )
}
