'use client'

import type { UserSearchResult } from '@bookswap/shared'
import { describeError } from '@/app/lib/api'
import { countNoun } from '@/app/lib/time-ago'
import { useSession } from '@/app/lib/use-session'
import { useGuestRedirect } from '@/app/lib/use-login-redirect'
import { useFoundUserActions, type FoundUserActions } from '../model/use-found-user-actions'
import { useUserSearchAddress } from '../model/use-user-search-address'
import { searchFailureDetail, type UserSearchView } from '../model/user-search'
import { FoundUserList } from './FoundUserList'
import { FailureCard, NobodyFound, SearchSkeleton } from './UserSearchFeedback'
import { UserSearchForm } from './UserSearchForm'
import { UserSearchFrame } from './UserSearchFrame'

const NO_RESULTS: readonly UserSearchResult[] = []
const PEOPLE = ['людина', 'людини', 'людей'] as const

/** `/friends/search`: the whole answer of the people search, for signed-in people only. */
export function UserSearchScreen() {
  const { state: session, reload } = useSession()

  useGuestRedirect(session.status)

  switch (session.status) {
    case 'loading':
      return (
        <UserSearchFrame>
          <p className="user-search__note">Перевіряємо сесію…</p>
        </UserSearchFrame>
      )
    case 'guest':
      return (
        <UserSearchFrame>
          <section className="user-search__panel" aria-labelledby="user-search-guest">
            <h2 id="user-search-guest" className="user-search__panel-title">
              Потрібен вхід
            </h2>
            <p className="user-search__panel-text">Переадресовуємо…</p>
          </section>
        </UserSearchFrame>
      )
    case 'error':
      // Not a sign-out: the session could not be checked (5xx, network). Nowhere to redirect —
      // say what failed and let the person ask again.
      return (
        <UserSearchFrame>
          <FailureCard title={session.message} onRetry={reload} />
        </UserSearchFrame>
      )
    case 'authenticated':
      // Keyed by the person: another account never starts from the previous one's search.
      return <UserSearchPage key={session.user.id} viewerId={session.user.id} />
  }
}

function UserSearchPage({ viewerId }: { viewerId: string }) {
  const search = useUserSearchAddress(viewerId)
  const actions = useFoundUserActions(
    viewerId,
    search.view.status === 'ready' ? search.view.results : NO_RESULTS,
    search.active,
  )
  const error = search.errors.form

  return (
    <UserSearchFrame>
      <div className="user-search__content">
        <UserSearchForm
          text={search.text}
          loading={search.view.status === 'loading'}
          error={error}
          onTextChange={(text) => {
            actions.dismissFailure()
            search.changeText(text)
          }}
          onSubmit={search.submit}
        />
        {actions.failure !== undefined && (
          <p className="user-search__alert" role="alert">
            {describeError(actions.failure)}
          </p>
        )}
        <ScreenBody view={search.view} actions={actions} onRetry={search.submit} />
      </div>
    </UserSearchFrame>
  )
}

type ScreenBodyProps = {
  view: UserSearchView
  actions: FoundUserActions
  onRetry: () => void
}

function ScreenBody({ view, actions, onRetry }: ScreenBodyProps) {
  switch (view.status) {
    case 'idle':
      // The hint under the field (or the validation message in its place) says what to type.
      return null
    case 'waiting':
    case 'loading':
      return <SearchSkeleton />
    case 'failed':
      return (
        <FailureCard
          title="Не вдалося виконати пошук"
          detail={searchFailureDetail(view.error)}
          onRetry={onRetry}
        />
      )
    case 'ready':
      return view.results.length === 0 ? (
        <NobodyFound query={view.query} />
      ) : (
        <section aria-label="Результати пошуку людей" className="user-search__results">
          <p className="user-search__count" role="status">
            Знайдено: {countNoun(view.results.length, PEOPLE)}
          </p>
          <div className="user-search__card">
            <FoundUserList results={view.results} actions={actions} />
          </div>
        </section>
      )
  }
}
