'use client'

import Link from 'next/link'
import { useId, useRef, useState } from 'react'
import type { VisibleCopy, VisibleLibraryResponse } from '@bookswap/shared'
import { CheckIcon, SearchIcon, XIcon } from 'lucide-react'
import { useMediaQuery } from '@/app/lib/use-media-query'
import { countNoun } from '@/app/lib/time-ago'
import { ShelfCover } from '@/components/ShelfCover'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { BorrowRequestForm } from '@/features/loans/index.client'
import {
  SHELF_FILTERS,
  SHELF_FILTER_LABELS,
  SHELF_PREVIEW,
  filterShelf,
  shelfBooks,
  type ShelfBook,
  type ShelfFilter,
} from '../model/person-shelf-view'

/** As `BorrowRequestForm`: from here the form has room of its own; below it, it is the phone's sheet. */
const WIDE = '(min-width: 48rem)'

interface PersonShelfProps {
  shelf: VisibleLibraryResponse
  /** Reads the shelf (and the profile around it) again once a request is settled. */
  onRequested: () => Promise<unknown>
}

/** The book a request form is open for: kept above the grid, so a re-read shelf does not close it. */
interface OpenRequest {
  copy: VisibleCopy
  book: ShelfBook
}

/**
 * The canvas «Бібліотека» of «Профіль друга»: the search («Назва або автор») and the chips over a grid
 * of covers, each with its availability and one action. Both narrow the shelf already loaded — no
 * request. «Попросити» opens the existing `BorrowRequestForm`: in a dialog on a wide screen, as the
 * canvas draws it, and in the form's own sheet on a phone.
 */
export function PersonShelf({ shelf, onRequested }: PersonShelfProps) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<ShelfFilter>('all')
  const [expanded, setExpanded] = useState(false)
  const [open, setOpen] = useState<OpenRequest>()
  const returnFocus = useRef<HTMLElement | null>(null)
  const books = shelfBooks(shelf.groups)

  if (books.length === 0) {
    return (
      <div className="person-empty">
        <h3 className="person-empty__title">У бібліотеці поки немає книжок</h3>
        <p className="person-empty__text">
          Щойно в бібліотеці з’являться книжки, ви побачите їх тут.
        </p>
        <Link className="person-button person-button--secondary" href="/friends">
          До списку друзів
        </Link>
      </div>
    )
  }

  const matching = filterShelf(books, query, filter)
  const shown = expanded ? matching : matching.slice(0, SHELF_PREVIEW)

  const close = () => {
    setOpen(undefined)
    const target = returnFocus.current

    returnFocus.current = null
    // The form takes the focus with it: back to «Попросити», or — once the re-read shelf no longer
    // offers it — nowhere new, rather than to the top of the page.
    if (target?.isConnected === true) target.focus()
  }

  return (
    <>
      <div className="person-shelf__tools">
        <div className="person-search">
          <SearchIcon className="person-search__icon" aria-hidden="true" />
          <label htmlFor="person-shelf-query" className="sr-only">
            Пошук у бібліотеці
          </label>
          <input
            id="person-shelf-query"
            className="person-search__input"
            type="search"
            autoComplete="off"
            placeholder="Назва або автор"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
            }}
          />
          {query !== '' && (
            <button
              type="button"
              className="person-search__clear"
              aria-label="Очистити пошук"
              onClick={() => {
                setQuery('')
              }}
            >
              <XIcon aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="person-chips" role="group" aria-label="Фільтр">
          {SHELF_FILTERS.map((value) => (
            <button
              key={value}
              type="button"
              className="person-chip"
              aria-pressed={filter === value}
              onClick={() => {
                setFilter(value)
              }}
            >
              {SHELF_FILTER_LABELS[value]}
            </button>
          ))}
        </div>
      </div>

      {matching.length === 0 ? (
        <div className="person-empty person-empty--quiet" role="status">
          <h3 className="person-empty__title">Нічого не знайдено</h3>
          <p className="person-empty__text">Спробуйте іншу назву або фільтр «Усі».</p>
        </div>
      ) : (
        <ul className="person-books" aria-label="Книжки">
          {shown.map((book) => (
            <BookCard
              key={book.key}
              book={book}
              onAsk={(copy, trigger) => {
                returnFocus.current = trigger
                setOpen({ copy, book })
              }}
            />
          ))}
        </ul>
      )}

      {!expanded && matching.length > SHELF_PREVIEW && (
        <button
          type="button"
          className="person-more"
          onClick={() => {
            setExpanded(true)
          }}
        >
          Показати всі {countNoun(matching.length, ['книжку', 'книжки', 'книжок'])}
        </button>
      )}

      {open !== undefined && (
        <RequestForm
          request={open}
          ownerName={shelf.owner.displayName}
          onSettled={onRequested}
          onClose={close}
        />
      )}
    </>
  )
}

function BookCard({
  book,
  onAsk,
}: {
  book: ShelfBook
  onAsk: (copy: VisibleCopy, trigger: HTMLElement) => void
}) {
  const titleId = useId()
  const { action, availability } = book

  return (
    <li className="person-book">
      <ShelfCover
        bookId={book.workId}
        url={book.coverUrl}
        title={book.title}
        authors={book.authors}
      />
      <div className="person-book__text">
        <Link id={titleId} className="person-book__title" href={`/works/${book.workId}`}>
          {book.title}
        </Link>
        {book.authors !== '' && <span className="person-book__author">{book.authors}</span>}
        <span className="person-book__avail" data-tone={availability.tone}>
          <i aria-hidden="true" />
          <span className="person-book__avail-long">{availability.text}</span>
          <span className="person-book__avail-short" aria-hidden="true">
            {availability.short}
          </span>
        </span>
      </div>
      {action.kind === 'request' ? (
        <button
          type="button"
          className="person-button person-button--secondary person-book__action"
          aria-describedby={titleId}
          onClick={(event) => {
            onAsk(action.copy, event.currentTarget)
          }}
        >
          Попросити
        </button>
      ) : action.kind === 'mine' ? (
        // The viewer's own loan: the way to THIS loan, not a second request.
        <Link
          className="person-button person-button--sent person-book__action"
          href={action.href}
          aria-describedby={titleId}
        >
          <CheckIcon aria-hidden="true" />
          {action.label}
        </Link>
      ) : (
        <button
          type="button"
          className="person-button person-button--secondary person-book__action"
          aria-describedby={titleId}
          disabled
        >
          Недоступна зараз
        </button>
      )}
    </li>
  )
}

/**
 * The existing «Попросити книжку» form. On a wide screen the canvas puts it in a dialog over the
 * shelf; on a phone the form opens its own sheet. It stays open over a re-read shelf: its outcome
 * («Запит надіслано») outlives the copy no longer being `canRequest`.
 */
function RequestForm({
  request,
  ownerName,
  onSettled,
  onClose,
}: {
  request: OpenRequest
  ownerName: string
  onSettled: () => Promise<unknown>
  onClose: () => void
}) {
  const wide = useMediaQuery(WIDE)
  const { copy, book } = request
  const form = (
    <BorrowRequestForm
      copyId={copy.id}
      bookTitle={book.title}
      ownerName={ownerName}
      myLoanId={copy.myActiveLoan?.id ?? null}
      expectedReturnAt={copy.expectedReturnAt}
      onSettled={async () => {
        await onSettled()
      }}
      onClose={onClose}
    />
  )

  if (!wide) return form

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="canvas-palette person-request sm:max-w-[520px]"
      >
        <DialogHeader>
          <DialogTitle className="person-request__title">Попросити книжку</DialogTitle>
          <DialogDescription className="person-request__book">
            {book.title}
            {book.authors !== '' && ` · ${book.authors}`} · власник: {ownerName}
          </DialogDescription>
        </DialogHeader>
        {form}
      </DialogContent>
    </Dialog>
  )
}
