'use client'

import { ChevronRightIcon } from 'lucide-react'
import Link from 'next/link'
import type { CatalogDiscoveryResult } from '@bookswap/shared'
import { personHref } from '@/app/lib/person-href'
import { UserAvatar } from '@/components/Friends/UserAvatar'
import { ShelfCover } from '@/components/ShelfCover'
import { NetworkOwnerCopies, type RequestOutcome } from '@/features/network/index.client'
import { catalogBookView } from '../model/catalog-view'

export interface RowRequestCallbacks {
  onRequested: (outcome: RequestOutcome) => void | Promise<void>
  onOutcomeClosed: (outcome: RequestOutcome) => void
}

type CatalogResultRowProps = RowRequestCallbacks & { result: CatalogDiscoveryResult }

/**
 * One found work (canvas «Рядок результату»): the whole left part is the link to the work — named by
 * its title, the rest of the line describes it — and «Відкрити» is a stop of its own. Under them, every
 * owner with their copies and «Попросити» (`NetworkOwnerCopies`): the request is made right from the
 * results, and the server's `canRequest` decides whether it can be.
 */
export function CatalogResultRow({ result, onRequested, onOutcomeClosed }: CatalogResultRowProps) {
  const book = catalogBookView(result)
  const titleId = `catalog-row-${book.workId}`
  const detailsId = `${titleId}-details`

  return (
    <li data-slot="result-card" className="catalog-row">
      <div className="catalog-row__main">
        <Link
          className="catalog-row__link"
          href={book.href}
          aria-labelledby={titleId}
          aria-describedby={detailsId}
        >
          <span className="catalog-row__cover">
            <ShelfCover
              bookId={book.workId}
              url={book.coverUrl}
              title={book.title}
              authors={book.authors}
            />
          </span>
          <span className="catalog-row__text">
            <span id={titleId} className="catalog-row__title">
              {book.title}
            </span>
            <span id={detailsId} className="catalog-row__details">
              <span className="catalog-row__meta">
                {[book.meta, book.editionsLabel]
                  .filter((part) => part !== undefined && part !== '')
                  .join(' · ')}
              </span>
              <span className="catalog-row__friends" data-has-friends={book.friendCount > 0}>
                {book.friends.length > 0 && (
                  <span className="catalog-row__avatars" aria-hidden="true">
                    {book.friends.map((friend) => (
                      <UserAvatar
                        key={friend.id}
                        user={friend}
                        variant="pastel"
                        className="catalog-row__avatar"
                      />
                    ))}
                  </span>
                )}
                <span className="catalog-row__friends-label">{book.friendsLabel}</span>
              </span>
            </span>
          </span>
        </Link>

        <Link
          className="catalog-button catalog-button--secondary catalog-row__open"
          href={book.href}
          aria-label={`Відкрити: ${book.title}`}
        >
          <span className="catalog-row__open-label">Відкрити</span>
          <ChevronRightIcon aria-hidden="true" />
        </Link>
      </div>

      <ul className="catalog-row__owners">
        {result.locations.map((location) => (
          <li key={location.owner.id} className="catalog-owner">
            <span className="catalog-owner__who">
              <Link href={location.relation === 'SELF' ? '/library' : personHref(location.owner)}>
                {location.relation === 'SELF'
                  ? 'У моїй бібліотеці'
                  : `У ${location.owner.displayName}`}
              </Link>{' '}
              · доступних примірників: {location.availableCopies}
            </span>
            <NetworkOwnerCopies
              owner={location}
              bookTitle={book.title}
              onRequested={onRequested}
              onOutcomeClosed={onOutcomeClosed}
            />
          </li>
        ))}
      </ul>
    </li>
  )
}
