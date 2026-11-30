import Link from 'next/link'
import type { ReactNode } from 'react'
import type { BorrowedLibraryGroup, LibraryGroup } from '@bookswap/shared'
import { AuthorLine } from '@/components/BookParts'
import { ShelfCover } from '@/components/ShelfCover'
import { cn } from '@/lib/utils'
import { editionSummary, type ShelfPlace } from '../model/shelf-view'

/**
 * The card's one link is stretched over the whole card, so the card is the link. Whatever else on the
 * card is interactive sits above that layer (`relative z-10`). The focus ring is drawn by the card
 * (globals.css, «Моя бібліотека»): around the cover in the grid, around the row in the list.
 */
const STRETCHED_LINK =
  'after:absolute after:inset-0 after:rounded-[inherit] after:content-[""] focus-visible:outline-none'

type ShelfCardProps = {
  group: LibraryGroup | BorrowedLibraryGroup
  /** Where the title, and with it the whole card, leads. */
  href: string
  /** Where the book is: its one copy's place, or a summary of its copies. */
  place: ShelfPlace
  /** A card with one copy: that copy's menu, in the card's corner. */
  corner?: ReactNode
  /** A card with several copies: a row for each, so each copy keeps its own way in and its menu. */
  copies?: ReactNode
  /** What belongs to the whole card rather than to one copy, under everything else. */
  footer?: ReactNode
}

/**
 * An edition on the shelf (canvas «Картка книжки» and «Рядок списку»): the cover, the title, the
 * author, the edition, where it is. The grid and the list are the same markup; the shelf's class
 * lays it out. Copies are grouped by edition but each stays its own: the number is a `COUNT` of
 * copies, not a "how many" field (§3), so each can be opened, edited and deleted on its own.
 */
export function ShelfCard({ group, href, place, corner, copies, footer }: ShelfCardProps) {
  const edition = editionSummary(group.edition)

  return (
    // `data-shelf-card`: the card as the browser specs find it, apart from the classes that style it.
    <li className="shelf-card relative" data-shelf-card="">
      <span className="shelf-card__cover">
        <ShelfCover
          bookId={group.edition.id}
          url={group.edition.coverUrl}
          title={group.work.title}
          authors={group.authors.map((author) => author.name).join(', ')}
        />
      </span>
      <div className="shelf-card__body">
        <Link className={cn('shelf-card__title', STRETCHED_LINK)} href={href}>
          {group.work.title}
          {group.counts.total > 1 && ` ×${String(group.counts.total)}`}
        </Link>
        <span className="shelf-card__author">
          <AuthorLine authors={group.authors} />
        </span>
        {edition !== '' && <span className="shelf-card__edition">{edition}</span>}
        <PlaceLine place={place} />
      </div>
      {copies !== undefined && <ul className="shelf-card__copies">{copies}</ul>}
      {corner !== undefined && <div className="shelf-card__corner absolute z-10">{corner}</div>}
      {footer !== undefined && <div className="shelf-card__footer relative z-10">{footer}</div>}
    </li>
  )
}

/** The dot repeats the text's meaning in colour; the text alone already says it. */
export function PlaceLine({ place }: { place: ShelfPlace }) {
  return (
    <span className="shelf-place" data-tone={place.tone}>
      <i aria-hidden="true" className="shelf-place__dot" />
      <span className="shelf-place__text">{place.text}</span>
    </span>
  )
}

type ShelfCopyRowProps = {
  /** 1-based, in the order the API gives the copies: the oldest first. */
  number: number
  title: string
  /** The copy's own page; a borrowed copy has none. */
  href?: string
  place: ShelfPlace
  menu: ReactNode
  children?: ReactNode
}

/**
 * One copy of a card that holds several: its own link by its id, its place, its menu. The link is
 * named after the book too, so «Примірник 2» of one card is told apart from that of the next.
 */
export function ShelfCopyRow({ number, title, href, place, menu, children }: ShelfCopyRowProps) {
  const label = (
    <>
      Примірник {number}
      <span className="sr-only"> «{title}»</span>
    </>
  )

  return (
    <li className="shelf-copy">
      <span className="shelf-copy__text">
        {href === undefined ? (
          <span className="shelf-copy__name">{label}</span>
        ) : (
          <Link className="shelf-copy__name relative z-10" href={href}>
            {label}
          </Link>
        )}
        <PlaceLine place={place} />
      </span>
      {menu}
      {children}
    </li>
  )
}
