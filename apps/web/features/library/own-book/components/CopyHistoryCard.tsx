'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { UserAvatar } from '@/components/Friends/UserAvatar'
import { Skeleton } from '@/components/ui/skeleton'
import type { CopyHistoryView, HistoryRow } from '../model/copy-history-view'
import type { CopyHistoryState } from '../model/use-own-book'

type CopyHistoryCardProps = {
  copyId: string
  state: CopyHistoryState
  view: CopyHistoryView | undefined
  onRetry: () => void
}

/**
 * Canvas «Історія позик»: who has had this copy, the open loan first. The whole history, with
 * requests nobody acted on, stays on `/copies/:id/history`. Its failure stays inside this card.
 */
export function CopyHistoryCard({ copyId, state, view, onRetry }: CopyHistoryCardProps) {
  return (
    <section className="own-book-card own-book-history" aria-labelledby="own-book-history">
      <div className="own-book-card__head">
        <h2 id="own-book-history" className="own-book-card__title">
          Історія позик
        </h2>
        <span className="own-book-card__aside">
          {view !== undefined && <>{view.countLabel} · </>}
          <Link href={`/copies/${encodeURIComponent(copyId)}/history`}>Уся історія</Link>
        </span>
      </div>

      {state.status === 'loading' && (
        <div className="own-book-history__loading" aria-busy="true">
          <span className="sr-only">Завантажую історію…</span>
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      )}

      {state.status === 'error' && (
        <div className="own-book-history__failure" role="alert">
          <p className="own-book-error">{state.message}</p>
          <button type="button" data-ui="button" className="own-book-button" onClick={onRetry}>
            Спробувати ще раз
          </button>
        </div>
      )}

      {view !== undefined &&
        (view.rows.length === 0 ? (
          <p className="own-book-history__empty">Цю книжку ще нікому не позичали.</p>
        ) : (
          <ul className="own-book-history__list">
            {view.rows.map((row) => (
              <li key={row.key}>
                <HistoryLine row={row} />
              </li>
            ))}
          </ul>
        ))}
    </section>
  )
}

function HistoryLine({ row }: { row: HistoryRow }) {
  const body: ReactNode = (
    <>
      {row.person === null ? (
        <span className="own-book-history__guest" aria-hidden="true">
          Г
        </span>
      ) : (
        <UserAvatar user={row.person} variant="pastel" className="own-book-history__avatar" />
      )}
      <span className="own-book-history__text">
        <span className="own-book-history__who">{row.who}</span>
        <span className="own-book-history__period">{row.period}</span>
        <span className="own-book-history__note" data-tone={row.tone}>
          {row.note}
        </span>
      </span>
    </>
  )

  return row.href === null ? (
    <div className="own-book-history__row">{body}</div>
  ) : (
    <Link className="own-book-history__row" href={row.href}>
      {body}
    </Link>
  )
}
