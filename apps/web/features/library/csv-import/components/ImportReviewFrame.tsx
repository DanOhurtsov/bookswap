import { LoaderCircleIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { ImportPageHead } from './ImportPageHead'

type ImportReviewFrameProps = {
  lede?: string
  actions?: ReactNode
  children: ReactNode
}

/**
 * The page around every state of a draft — waiting, failed, open, finished — so the way back, the
 * title and the steps never jump as the draft loads. `.canvas-theme` is on the <main> for the same
 * reason: the palette is chosen by that class, and the page never changes colour on the way.
 */
export function ImportReviewFrame({ lede, actions, children }: ImportReviewFrameProps) {
  return (
    <main className="page canvas-theme import-page import-page--review">
      <ImportPageHead
        step="review"
        title="Перевірка імпорту"
        {...(lede === undefined ? {} : { lede })}
        {...(actions === undefined ? {} : { actions })}
      />
      {children}
    </main>
  )
}

/** Before the draft's first answer — the route's Suspense fallback shows the same thing. */
export function ImportDraftPending() {
  return (
    <ImportReviewFrame>
      <p className="import-loading" role="status">
        <LoaderCircleIcon aria-hidden="true" className="motion-safe:animate-spin" />
        Завантажую чернетку…
      </p>
    </ImportReviewFrame>
  )
}
