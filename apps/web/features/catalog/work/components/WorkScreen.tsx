'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, type ReactNode } from 'react'
import { useWork } from '@/app/lib/use-catalog'
import { LoginLink, useGuestRedirect } from '@/app/lib/use-login-redirect'
import { useSession } from '@/app/lib/use-session'
import { useWishlist } from '@/app/lib/use-wishlist'
import { FormStatus } from '@/components/Form/FormStatus'
import { WorkBack } from './WorkBack'
import { WorkDetail } from './WorkDetail'

/**
 * `/works/[id]` (canvas «Work Page upd»): the work's header and actions, «Про книжку», «Видання»,
 * «Оригінал і переклади», the viewer's own «Мій статус читання», «У друзів» and «Хто брав цю книжку».
 *
 * No copies of anyone's are listed as a catalog: the catalog is the same for everyone, and who owns
 * what lives in the libraries by the §9 matrix — «У друзів» shows only what friends let the viewer see.
 */
export function WorkScreen({ workId }: { workId: string }) {
  const router = useRouter()
  const { state: session, reload: reloadSession } = useSession()
  const { state, reload, canonicalWorkId } = useWork(workId)
  const wishlist = useWishlist()

  useGuestRedirect(session.status)

  /**
   * §6.3: reading a merged work answers 301 on the canonical one, and `fetch` follows it — so the data
   * below is already right, and only the address bar is stale. Left alone it is the stale part that
   * spreads: the URL people copy out of it, bookmark and paste into chats would keep pointing at a
   * duplicate whose page is empty of everything but a title.
   *
   * `replace`, not `push`: the merged id is not a place worth being able to navigate back to.
   */
  useEffect(() => {
    if (canonicalWorkId !== null) router.replace(`/works/${encodeURIComponent(canonicalWorkId)}`)
  }, [canonicalWorkId, router])

  if (session.status === 'loading' || state.status === 'loading') return <WorkLoading />

  // A failed session check is NOT «you are signed out»: the redirect happens only for `guest`, so
  // «Переадресовую…» would never come true here.
  if (session.status === 'error') {
    return (
      <WorkShell>
        <FormStatus error={new Error(session.message)} />
        <p className="form__aside">
          <button type="button" className="work-link-button" onClick={reloadSession}>
            Спробувати ще раз
          </button>{' '}
          · <LoginLink>Увійти</LoginLink>
        </p>
      </WorkShell>
    )
  }

  if (session.status !== 'authenticated') {
    return (
      <WorkShell>
        <p className="status status--pending">Потрібен вхід. Переадресовую…</p>
      </WorkShell>
    )
  }

  if (state.status === 'error') {
    return (
      <WorkShell>
        <div className="work-missing">
          <h1>Книжку не відкрито</h1>
          <FormStatus error={new Error(state.message)} />
          <p>Можливо, посилання застаріло або книжку об’єднали з іншою в каталозі.</p>
          <Link href="/catalog" className="work-button work-button--primary">
            До каталогу
          </Link>
        </div>
      </WorkShell>
    )
  }

  return (
    <WorkDetail
      // Another work (a merge redirect, another address) is another resource: its corrections,
      // add-copy draft and request forms start over instead of carrying the last work's state.
      key={state.detail.work.id}
      detail={state.detail}
      routeWorkId={workId}
      user={session.user}
      wishlist={wishlist}
      reload={reload}
    />
  )
}

function WorkShell({ children }: { children: ReactNode }) {
  return (
    <main className="page canvas-theme work-page">
      <WorkBack />
      {children}
    </main>
  )
}

/** The canvas skeleton: the cover and the title's lines, then two cards. */
function WorkLoading() {
  return (
    <WorkShell>
      <div className="work-skeleton" aria-busy="true" aria-label="Завантажуємо книжку">
        <div className="work-skeleton__head">
          <span className="work-skeleton__cover work-sk" />
          <span className="work-skeleton__lines">
            <span className="work-sk work-skeleton__title" />
            <span className="work-sk work-skeleton__author" />
            <span className="work-sk work-skeleton__meta" />
          </span>
        </div>
        <span className="work-sk work-skeleton__card" />
        <span className="work-sk work-skeleton__card work-skeleton__card--tall" />
        <span className="sr-only">Завантажую…</span>
      </div>
    </WorkShell>
  )
}
