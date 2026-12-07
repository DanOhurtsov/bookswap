'use client'

import Link from 'next/link'
import { CircleCheckIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { LibraryImportDraftResponse } from '@bookswap/shared'
import { ActivationChecklist } from '@/features/library/activation/index.client'
import { committedHeading } from '../model/import-draft-view'

type ImportCommittedNoticeProps = {
  draft: LibraryImportDraftResponse
  /**
   * The commit was made from this screen. The button that made it is gone with the rows, so focus
   * comes here rather than falling back to the top of the page. A draft opened already committed
   * leaves focus where the browser puts it.
   */
  focusOnArrival: boolean
}

/** Canvas «Imports Page upd», the done state: what the commit created, and the way to see it. */
export function ImportCommittedNotice({ draft, focusOnArrival }: ImportCommittedNoticeProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const created = draft.import.createdCopyCount

  useEffect(() => {
    if (focusOnArrival) headingRef.current?.focus()
  }, [focusOnArrival])

  return (
    <>
      <section className="import-done" role="status">
        <span className="import-done__icon" aria-hidden="true">
          <CircleCheckIcon />
        </span>
        <h2 tabIndex={-1} ref={headingRef}>
          {committedHeading(created)}
        </h2>
        <p>
          Цей імпорт уже завершено
          {created === null ? '.' : `: додано примірників — ${String(created)}.`}
        </p>
        <div className="import-done__actions">
          <Link className="import-button import-button--primary" href="/library">
            До бібліотеки
          </Link>
        </div>
      </section>

      {/* Stage 8h-2 (R11): the commit invalidated `['activation']`, so this is
          the count after the import, not the one from before it. */}
      <ActivationChecklist />
    </>
  )
}
