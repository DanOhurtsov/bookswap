'use client'

import type { ReactNode } from 'react'

const SKELETON_ROWS = ['skeleton-1', 'skeleton-2', 'skeleton-3', 'skeleton-4'] as const

/** Canvas «03 · loading»: four events drawn where the history will be; said once, not drawn twice. */
export function CopyHistorySkeleton() {
  return (
    <>
      <p className="sr-only" role="status">
        Завантажую історію…
      </p>
      <div className="copy-history-card copy-history-skeleton" aria-hidden="true">
        {SKELETON_ROWS.map((key) => (
          <span key={key} className="copy-history-skeleton__row">
            <span className="shelf-skeleton copy-history-skeleton__marker" />
            <span className="copy-history-skeleton__lines">
              <span className="shelf-skeleton copy-history-skeleton__line" />
              <span className="shelf-skeleton copy-history-skeleton__line copy-history-skeleton__line--short" />
            </span>
          </span>
        ))}
      </div>
    </>
  )
}

/**
 * Canvas «02 · empty», without its «Додано в бібліотеку» event: the answer has no such fact, and an
 * invented one would be the only false line on the page.
 */
export function CopyHistoryEmpty() {
  return (
    <p className="copy-history-empty">
      Цей примірник ще нікому не позичали. Тут з’являться всі позики й запити.
    </p>
  )
}

type CopyHistoryFailureProps = {
  title: string
  text: string | null
  /** The server's or the browser's own words, under the explanation. */
  message: string | null
  /** «Спробувати ще раз» and the like; `null` where asking again cannot help. */
  actions: ReactNode
}

/** Canvas «04 · error»: what failed, what to do, and the way to do it. Announced as it appears. */
export function CopyHistoryFailure({ title, text, message, actions }: CopyHistoryFailureProps) {
  return (
    <div className="copy-history-failure" role="alert">
      <h2 className="copy-history-failure__title">{title}</h2>
      {text !== null && <p className="copy-history-failure__text">{text}</p>}
      {message !== null && message !== '' && (
        <p className="copy-history-failure__text">{message}</p>
      )}
      {actions !== null && <div className="copy-history-failure__actions">{actions}</div>}
    </div>
  )
}
