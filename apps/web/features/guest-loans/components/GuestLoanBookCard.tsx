'use client'

import { ShelfCover } from '@/components/ShelfCover'

/** The book a guest loan is for: the copy's own book, chosen before the form opens. */
export type GuestLoanBook = {
  /** Picks the drawn cover's colours (the edition's id, as on the shelf). */
  coverId: string
  coverUrl: string | null
  title: string
  /** The authors' names, comma-separated; `''` when none are known. */
  authors: string
}

type GuestLoanBookCardProps = {
  /** Ties the caption to the card, so a screen reader names the group «Книжка». */
  id: string
  book: GuestLoanBook
}

/**
 * Canvas «1. Книжка», chosen: the cover, the title, the author. Not a picker — the dialog opens from
 * one copy, so the book is already settled and the card only says which one it is.
 */
export function GuestLoanBookCard({ id, book }: GuestLoanBookCardProps) {
  return (
    <div className="guest-loan-book" role="group" aria-labelledby={id}>
      <span className="guest-loan-book__caption" id={id}>
        Книжка
      </span>
      <div className="guest-loan-book__card">
        <span className="guest-loan-book__cover">
          <ShelfCover
            bookId={book.coverId}
            url={book.coverUrl}
            title={book.title}
            authors={book.authors}
          />
        </span>
        <span className="guest-loan-book__text">
          <span className="guest-loan-book__title">{book.title}</span>
          {book.authors !== '' && <span className="guest-loan-book__authors">{book.authors}</span>}
        </span>
      </div>
    </div>
  )
}
