import { Suspense } from 'react'
import { UserSearchFrame, UserSearchScreen } from '@/features/user-search/index.client'

export default function FriendsSearchPage() {
  return (
    // `useSearchParams` in the screen needs a boundary of its own.
    <Suspense
      fallback={
        <UserSearchFrame>
          <p className="user-search__note">Читаємо запит…</p>
        </UserSearchFrame>
      }
    >
      <UserSearchScreen />
    </Suspense>
  )
}
