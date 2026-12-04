import Link from 'next/link'
import type { ReactNode } from 'react'
import { ArrowLeftIcon, ChevronLeftIcon } from 'lucide-react'

type UserSearchFrameProps = {
  children: ReactNode
}

/**
 * `/friends/search` around its content (canvas «Search Page upd»): «← Друзі», the title and the
 * lead. On a phone the link and the title become the canvas's bar — «‹» beside the title — with the
 * lead under it. One link at every width: the arrow and its word are swapped by CSS, not the link.
 */
export function UserSearchFrame({ children }: UserSearchFrameProps) {
  return (
    <main className="page canvas-theme user-search-page">
      <header className="user-search__head">
        <div className="user-search__bar">
          <Link href="/friends" className="user-search__back">
            <ArrowLeftIcon className="user-search__back-arrow" aria-hidden="true" />
            <ChevronLeftIcon className="user-search__back-chevron" aria-hidden="true" />
            <span className="user-search__back-label">Друзі</span>
          </Link>
          <h1 className="user-search__title">Пошук людей</h1>
        </div>
        <p className="user-search__lead">
          Знаходьте людей серед усіх користувачів BookSwap і додавайте їх у друзі.
        </p>
      </header>
      {children}
    </main>
  )
}
