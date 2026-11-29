'use client'

import Link from 'next/link'
import { PlusIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { FormStatus } from '@/components/Form/FormStatus'
import { useSession } from '@/app/lib/use-session'
import { useGuestRedirect } from '@/app/lib/use-login-redirect'
import { LibrarySectionPage } from '@/features/library/sections/index.client'
import { useLibraryAddress } from '../model/use-library-address'
import { useShelfLayout } from '../model/use-shelf-list'
import { BorrowedShelf } from './BorrowedShelf'
import { OwnShelf } from './OwnShelf'
import type { ShelfFrameControls } from './ShelfFrame'

type LibraryScreenProps = {
  /**
   * Stage 8h-2: the activation checklist, composed by the route and rendered
   * here. Passed in rather than imported so that this screen keeps knowing
   * only about copies: what sits above the shelf is the page's decision, and
   * the server-rendered seed the checklist needs never has to travel through
   * this component (§3.4 — composition over another prop drilled down).
   */
  checklist?: ReactNode
}

/**
 * §6.4: the owner's library, drawn from the canvas «Моя бібліотека» (BS-135). The session guard comes
 * first, so everything below it can rely on a signed-in user; the shelf tabs then pick which shelf to
 * show.
 *
 * Every state is inside `.canvas-theme`, the waiting ones too: the canvas palette (globals.css) is
 * chosen by that class, so the page never changes colour as it loads.
 */
export function LibraryScreen({ checklist }: LibraryScreenProps) {
  return (
    <div className="canvas-theme library-screen">
      <LibrarySession checklist={checklist} />
    </div>
  )
}

function LibrarySession({ checklist }: LibraryScreenProps) {
  const { state: session } = useSession()

  useGuestRedirect(session.status)

  if (session.status === 'loading') {
    return (
      <LibrarySectionPage>
        <p className="status status--pending">Перевіряю сесію…</p>
      </LibrarySectionPage>
    )
  }

  if (session.status === 'error') {
    return (
      <LibrarySectionPage>
        <FormStatus error={new Error(session.message)} />
      </LibrarySectionPage>
    )
  }

  if (session.status !== 'authenticated') {
    return (
      <LibrarySectionPage>
        <p className="status status--pending">Потрібен вхід. Переадресовую…</p>
      </LibrarySectionPage>
    )
  }

  return <LibraryBody checklist={checklist} />
}

/**
 * The address and the layout live here, above the two shelves, so both survive a switch between
 * them: «Чужі в мене» is a shelf of its own kind, and crossing to it mounts another component.
 */
function LibraryBody({ checklist }: LibraryScreenProps) {
  const { view, filters, sort, selectView, applyFilters, selectSort } = useLibraryAddress()
  const [layout, setLayout] = useShelfLayout()
  const controls: ShelfFrameControls = {
    view,
    sort,
    layout,
    onSelectView: selectView,
    onSort: selectSort,
    onLayout: setLayout,
  }

  return (
    <LibrarySectionPage actions={<LibraryActions />}>
      {checklist}

      {view === 'borrowed' ? (
        <BorrowedShelf controls={controls} />
      ) : (
        <OwnShelf view={view} filters={filters} controls={controls} onApplyFilters={applyFilters} />
      )}
    </LibrarySectionPage>
  )
}

/** The canvas puts «Додати книжку» beside the title; the CSV import is the same kind of way in. */
export function LibraryActions() {
  return (
    <div className="library-actions">
      <Link href="/catalog/new" className="library-button library-button--primary">
        <PlusIcon aria-hidden="true" />
        Додати книжку
      </Link>
      <Link href="/library/imports" className="library-button">
        Імпорт із CSV
      </Link>
    </div>
  )
}
