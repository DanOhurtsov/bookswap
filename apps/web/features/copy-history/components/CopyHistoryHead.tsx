'use client'

import Link from 'next/link'
import { ChevronLeftIcon } from 'lucide-react'
import type { Ref } from 'react'
import { ShelfCover } from '@/components/ShelfCover'
import type { CopyHistoryHead, CopyHistoryTrail } from '../model/copy-history-head'

/**
 * «‹ Моя бібліотека / Назва / Історія»: the way back everywhere, the rest only where there is room.
 * Until the way back is known an empty line keeps its place, so nothing below jumps when it comes.
 */
export function CopyHistoryTrailNav({ trail }: { trail: CopyHistoryTrail | null }) {
  if (trail === null) return <div className="copy-history-trail" aria-hidden="true" />

  return (
    <nav className="copy-history-trail" aria-label="Навігація">
      <Link className="copy-history-trail__back" href={trail.back.href}>
        <ChevronLeftIcon aria-hidden="true" />
        {trail.back.label}
      </Link>
      <span className="copy-history-trail__here">
        {trail.crumb !== null && (
          <>
            <span aria-hidden="true">/</span>
            <Link className="copy-history-trail__crumb" href={trail.crumb.href}>
              {trail.crumb.label}
            </Link>
          </>
        )}
        <span aria-hidden="true">/</span>
        <span aria-current="page">Історія</span>
      </span>
    </nav>
  )
}

type CopyHistoryHeadCardProps = {
  /** `null` until the history has come: the page's name stands, the book is not known yet. */
  head: CopyHistoryHead | null
  /** Draws the book's place as a skeleton while the history is on its way. */
  isLoading: boolean
  /** The page's name takes the focus after «Спробувати ще раз», whatever came back. */
  headingRef?: Ref<HTMLHeadingElement>
}

/**
 * Canvas head card: the cover, the page's name, the book with its work, the edition, the copy's page.
 * One card in every state, so its heading stays the same element while the history loads, fails or
 * comes: focus put on it survives the change.
 */
export function CopyHistoryHeadCard({ head, isLoading, headingRef }: CopyHistoryHeadCardProps) {
  return (
    <section className="copy-history-card copy-history-head" aria-labelledby="copy-history-title">
      {(head !== null || isLoading) && (
        <span className="copy-history-head__cover">
          {head === null ? (
            <span className="shelf-skeleton copy-history-skeleton__cover" aria-hidden="true" />
          ) : (
            <ShelfCover
              bookId={head.coverBookId}
              url={head.coverUrl}
              title={head.title}
              authors={head.authors}
            />
          )}
        </span>
      )}
      <div className="copy-history-head__text">
        <h1
          ref={headingRef}
          id="copy-history-title"
          className="copy-history-head__title"
          tabIndex={-1}
        >
          Історія примірника
        </h1>
        {head !== null && <HeadBook head={head} />}
        {head === null && isLoading && (
          <span className="copy-history-skeleton__lines" aria-hidden="true">
            <span className="shelf-skeleton copy-history-skeleton__line" />
            <span className="shelf-skeleton copy-history-skeleton__line copy-history-skeleton__line--short" />
          </span>
        )}
      </div>
    </section>
  )
}

function HeadBook({ head }: { head: CopyHistoryHead }) {
  return (
    <>
      <p className="copy-history-head__book">
        <Link className="copy-history-head__work" href={head.workHref}>
          {head.title}
        </Link>
        {head.authors !== '' && ` · ${head.authors}`}
      </p>
      {head.edition !== '' && <p className="copy-history-head__edition">{head.edition}</p>}
      {head.entryHref !== null && (
        <Link className="copy-history-head__entry" href={head.entryHref}>
          Сторінка примірника
        </Link>
      )}
    </>
  )
}
