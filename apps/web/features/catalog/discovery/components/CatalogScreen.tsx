'use client'

import { Suspense, type ReactNode } from 'react'
import { useGuestRedirect } from '@/app/lib/use-login-redirect'
import { useSession } from '@/app/lib/use-session'
import { CatalogSearch } from './CatalogSearch'

/**
 * `/catalog` (canvas «Catalog Page upd», Етап 9): physical copies the viewer can find among their own
 * and their friends' books. The address is read under `Suspense`; the guard comes before the search,
 * which needs the viewer whose cached pages it reads.
 */
export function CatalogScreen() {
  return (
    <Suspense
      fallback={
        <CatalogShell>
          <p className="status status--pending">Читаю запит…</p>
        </CatalogShell>
      }
    >
      <CatalogGuard />
    </Suspense>
  )
}

export function CatalogShell({ children }: { children: ReactNode }) {
  return (
    <main className="page canvas-theme catalog-page">
      <h1>Каталог</h1>
      {children}
    </main>
  )
}

function CatalogGuard() {
  const { state: session } = useSession()

  useGuestRedirect(session.status)

  if (session.status === 'loading') {
    return (
      <CatalogShell>
        <p className="status status--pending">Перевіряю сесію…</p>
      </CatalogShell>
    )
  }

  if (session.status !== 'authenticated') {
    return (
      <CatalogShell>
        <p className="status status--pending">Потрібен вхід. Переадресовую…</p>
      </CatalogShell>
    )
  }

  return (
    <CatalogShell>
      <CatalogSearch viewerId={session.user.id} />
    </CatalogShell>
  )
}
