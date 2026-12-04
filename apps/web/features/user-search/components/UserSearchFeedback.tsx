import Link from 'next/link'
import { useId } from 'react'
import { ZoomOutIcon } from 'lucide-react'
import { friendsTabHref } from '@/components/Friends/friends-view'

/** The invitations live on «Знайти друзів» of `/friends`: the empty answer sends the person there. */
const INVITE_HREF = friendsTabHref({ pathname: '/friends', search: '', hash: '' }, 'find')

const SKELETON_ROWS = [1, 2, 3] as const

/** The pause and the request (canvas «Шукаємо»): three rows drawn where the answer will be. */
export function SearchSkeleton() {
  return (
    <div className="user-search__card" role="status">
      {SKELETON_ROWS.map((row) => (
        <div key={row} className="user-search__row" aria-hidden="true">
          <span className="user-search__sk user-search__sk--avatar" />
          <span className="user-search__sk-lines">
            <span className="user-search__sk user-search__sk--name" />
            <span className="user-search__sk user-search__sk--relation" />
          </span>
          <span className="user-search__sk user-search__sk--action" />
        </div>
      ))}
      {/* After the rows: the first row keeps the canvas's `:first-child` without a line on top. */}
      <span className="sr-only">Шукаємо людей…</span>
    </div>
  )
}

/** An empty answer names the text and offers the invitation for someone not on BookSwap yet. */
export function NobodyFound({ query }: { query: string }) {
  const titleId = useId()

  return (
    <section className="user-search__panel" aria-labelledby={titleId}>
      <span className="user-search__panel-icon" aria-hidden="true">
        <ZoomOutIcon />
      </span>
      {/* Announced as the results count is: the answer arrived, and it is empty. */}
      <div role="status">
        <h2 id={titleId} className="user-search__panel-title">
          Нікого не знайдено за «{query}»
        </h2>
      </div>
      <p className="user-search__panel-text">
        Перевірте написання або введіть повну email-адресу. Людину, якої ще немає в BookSwap, можна
        запросити за посиланням.
      </p>
      <Link href={INVITE_HREF} className="user-search__button user-search__button--secondary">
        Запросити за посиланням
      </Link>
    </section>
  )
}

type FailureCardProps = {
  title: string
  detail?: string
  onRetry: () => void
}

/** A failure with its own retry: the search, or the session check before it. */
export function FailureCard({ title, detail, onRetry }: FailureCardProps) {
  return (
    <div className="user-search__failure" role="alert">
      <div className="user-search__failure-text">
        <p className="user-search__failure-title">{title}</p>
        {detail !== undefined && <p className="user-search__failure-detail">{detail}</p>}
      </div>
      <button
        type="button"
        className="user-search__button user-search__button--secondary"
        onClick={onRetry}
      >
        Спробувати ще раз
      </button>
    </div>
  )
}
