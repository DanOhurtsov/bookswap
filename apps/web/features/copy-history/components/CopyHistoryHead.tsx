'use client'

import Link from 'next/link'
import { ChevronLeftIcon } from 'lucide-react'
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

/** Canvas head card: the cover, the page's name, the book with its work, the edition, the copy's page. */
export function CopyHistoryHeadCard({ head }: { head: CopyHistoryHead }) {
  return (
    <section className="copy-history-card copy-history-head" aria-labelledby="copy-history-title">
      <span className="copy-history-head__cover">
        <ShelfCover
          bookId={head.coverBookId}
          url={head.coverUrl}
          title={head.title}
          authors={head.authors}
        />
      </span>
      <div className="copy-history-head__text">
        <h1 id="copy-history-title" className="copy-history-head__title">
          Історія примірника
        </h1>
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
      </div>
    </section>
  )
}
