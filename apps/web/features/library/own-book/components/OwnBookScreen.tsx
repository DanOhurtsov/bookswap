'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import type { OwnBookResponse } from '@bookswap/shared'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FormStatus } from '@/components/Form/FormStatus'
import { Skeleton } from '@/components/ui/skeleton'
import { useSession } from '@/app/lib/use-session'
import { LoginLink, useGuestRedirect } from '@/app/lib/use-login-redirect'
import { ReadingStatusCard } from '@/features/reading-status/index.client'
import { toCopyHistoryView } from '../model/copy-history-view'
import { toCopyPanel } from '../model/copy-panel'
import { today } from '../model/day'
import { toOwnBookView } from '../model/own-book-view'
import { useCopyRemoval, type Removal } from '../model/use-copy-removal'
import { useCopyHistory, useOwnBook, type OwnBook } from '../model/use-own-book'
import { CopyHistoryCard } from './CopyHistoryCard'
import { CopyPanelCard } from './CopyPanelCard'
import { EditCopyDialog } from './EditCopyDialog'
import { AvailabilityCard, FactsCard, NoteCard } from './OwnBookCards'
import { OwnBookHeader, OwnBookTrail } from './OwnBookHeader'

function Shell({ children }: { children: ReactNode }) {
  return <main className="page page--content canvas-theme own-book">{children}</main>
}

/**
 * `/library/:entryId`: the signed-in owner's page of ONE copy. The guard lives here and the data
 * below it (`OwnBookContent`), so nothing asks for the owner's copy before there is an owner.
 */
export function OwnBookScreen({ entryId }: { entryId: string }) {
  const { state: session, reload: reloadSession } = useSession()

  useGuestRedirect(session.status)

  if (session.status === 'loading') {
    return (
      <Shell>
        <p className="status status--pending">Завантажую…</p>
      </Shell>
    )
  }

  // A failed session check is not "you are signed out": only `guest` redirects.
  if (session.status === 'error') {
    return (
      <Shell>
        <FormStatus error={new Error(session.message)} />
        <p className="form__aside">
          <button type="button" onClick={reloadSession}>
            Спробувати ще раз
          </button>{' '}
          · <LoginLink>Увійти</LoginLink>
        </p>
      </Shell>
    )
  }

  if (session.status !== 'authenticated') {
    return (
      <Shell>
        <p className="status status--pending">Потрібен вхід. Переадресовую…</p>
      </Shell>
    )
  }

  // Keyed by owner: another account on the same tab is another page, not a transition of this one.
  return (
    <OwnBookContent
      key={session.user.id}
      entryId={entryId}
      guestLoans={session.features?.guestLoans === true}
    />
  )
}

function OwnBookContent({ entryId, guestLoans }: { entryId: string; guestLoans: boolean }) {
  const book = useOwnBook(entryId)
  const { state, retry } = book

  if (state.status === 'loading') {
    return (
      <Shell>
        <div className="own-book-loading" aria-busy="true">
          <p className="sr-only">Завантажую книжку…</p>
          <Skeleton className="h-52 w-full rounded-xl" />
          <Skeleton className="h-32 w-full rounded-xl" />
        </div>
      </Shell>
    )
  }

  if (state.status === 'not-found') {
    return (
      <Shell>
        <section className="own-book-card own-book-missing">
          <h1>Книжку не знайдено</h1>
          <FormStatus error={new Error(state.message)} />
          <Link className="own-book-button" href="/library">
            До моєї бібліотеки
          </Link>
        </section>
      </Shell>
    )
  }

  if (state.status === 'error') {
    return (
      <Shell>
        <section className="own-book-card own-book-missing">
          <FormStatus error={new Error(state.message)} />
          <div className="own-book-missing__actions">
            <button type="button" data-ui="button" className="own-book-button" onClick={retry}>
              Спробувати ще раз
            </button>
            <Link className="own-book-button" href="/library">
              До моєї бібліотеки
            </Link>
          </div>
        </section>
      </Shell>
    )
  }

  return <OwnBookPage entryId={entryId} data={state.data} book={book} guestLoans={guestLoans} />
}

type OwnBookPageProps = {
  entryId: string
  data: OwnBookResponse
  book: OwnBook
  guestLoans: boolean
}

/**
 * The canvas «Книжка в бібліотеці». One DOM order for every width: on a desktop the two columns are
 * real, on a tablet and a phone they dissolve (`display: contents`) into one grid or one column.
 */
function OwnBookPage({ entryId, data, book, guestLoans }: OwnBookPageProps) {
  const history = useCopyHistory(entryId)
  const removal = useCopyRemoval(entryId)
  const [editing, setEditing] = useState(false)
  const day = today()
  const view = toOwnBookView(data)
  const historyView =
    history.state.status === 'ready' ? toCopyHistoryView(history.state.entries, day) : undefined
  const panel = toCopyPanel({
    copy: data.copy,
    current: historyView?.current,
    guestLoans,
    today: day,
  })

  function closeEdit(): void {
    book.edit.clearError()
    setEditing(false)
  }

  return (
    <Shell>
      <OwnBookTrail title={view.title} />

      {removal.failure !== undefined && (
        <div className="alert alert--error" role="alert">
          <p>{removal.failure}</p>
        </div>
      )}

      <OwnBookHeader
        view={view}
        panel={panel}
        busy={removal.pending}
        onEdit={() => {
          setEditing(true)
        }}
        onRemove={removal.ask}
      />

      <div className="own-book-layout">
        <div className="own-book-layout__main">
          <div className="own-book-layout__panel">
            <CopyPanelCard
              copyId={entryId}
              book={{
                coverId: view.coverBookId,
                coverUrl: view.coverUrl,
                title: view.title,
                authors: view.authorNames,
              }}
              panel={panel}
              onHandedOver={book.refresh}
            />
          </div>
          <div className="own-book-layout__reading">
            {/* The work's status (one for every copy): the same card as on `/works/:id`. */}
            <ReadingStatusCard workId={view.workId} />
          </div>
          <div className="own-book-layout__facts">
            <FactsCard facts={view.facts} />
          </div>
          <div className="own-book-layout__note">
            <NoteCard
              note={view.note}
              onAdd={() => {
                setEditing(true)
              }}
            />
          </div>
        </div>
        <div className="own-book-layout__side">
          <div className="own-book-layout__availability">
            <AvailabilityCard copy={data.copy} view={view.availability} save={book.availability} />
          </div>
          <div className="own-book-layout__history">
            <CopyHistoryCard
              copyId={entryId}
              state={history.state}
              view={historyView}
              onRetry={history.retry}
            />
          </div>
        </div>
      </div>

      <EditCopyDialog copy={data.copy} open={editing} save={book.edit} onClose={closeEdit} />

      <ConfirmDialog
        open={removal.asking !== undefined}
        pending={removal.pending}
        onConfirm={removal.confirm}
        onCancel={removal.cancel}
        {...REMOVAL_DIALOG[removal.asking ?? 'archive']}
      />
    </Shell>
  )
}

const REMOVAL_DIALOG: Readonly<
  Record<Removal, { title: string; description: string; confirmLabel: string }>
> = {
  archive: {
    title: 'Перенести в архів?',
    description:
      'Книжка зникне з полиці для друзів, а запити на неї буде відхилено. Історія позик залишиться. Повернути на полицю можна з розділу «Архів».',
    confirmLabel: 'Перенести в архів',
  },
  // The shelf's own wording: the server deletes only a copy that never had a loan.
  delete: {
    title: 'Видалити примірник?',
    description:
      'Запис зникне з вашої бібліотеки разом із нотаткою. Видалити можна лише примірник, який ніколи не мав позичань (навіть відхилених чи скасованих): історія позичань не стирається. Якщо книжки вже немає у вас — скористайтеся «Архівувати».',
    confirmLabel: 'Видалити',
  },
}
