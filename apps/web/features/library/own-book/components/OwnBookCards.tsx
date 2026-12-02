'use client'

import { LockIcon } from 'lucide-react'
import { SwitchRow } from '@/components/ui/switch'
import { useToastManager } from '@/components/ui/toast'
import { describeError } from '@/app/lib/api'
import { ReadingStatusPanel } from '@/features/reading-status/index.client'
import { nextOwnerStatus } from '@/features/library/own-library/index'
import type { OwnCopy } from '@bookswap/shared'
import type { AvailabilityView, CopyFact } from '../model/own-book-view'
import type { CopySave } from '../model/use-own-book'

type AvailabilityCardProps = {
  copy: OwnCopy
  view: AvailabilityView
  save: CopySave
}

/**
 * «Можна попросити»: the owner's own status, `AVAILABLE` ⇄ `UNAVAILABLE` («Тимчасово не даю»). Who
 * sees the book is another axis (§4.5) and lives in the edit form.
 */
export function AvailabilityCard({ copy, view, save }: AvailabilityCardProps) {
  const toasts = useToastManager()

  async function toggle(): Promise<void> {
    const status = nextOwnerStatus(copy.status)

    if (await save.save({ status })) {
      toasts.add({
        title:
          status === 'AVAILABLE' ? 'Книжку знову можна попросити' : 'Книжку тимчасово не даєте',
      })
    }
  }

  return (
    <section className="own-book-card own-book-availability">
      <SwitchRow
        label="Можна попросити"
        description={view.hint}
        checked={view.checked}
        disabled={view.disabled || save.pending}
        onCheckedChange={() => void toggle()}
      />
      {save.error !== undefined && (
        <p className="own-book-error" role="alert">
          {describeError(save.error)}
        </p>
      )}
    </section>
  )
}

/**
 * «Мій статус читання» — the shared panel of the work (one status for every copy), framed as the
 * page's card. Its look inside is the reading-status feature's, shared with `/works/:id`.
 */
export function ReadingCard({ workId }: { workId: string }) {
  return (
    <div className="own-book-card own-book-reading">
      <ReadingStatusPanel workId={workId} />
    </div>
  )
}

export function FactsCard({ facts }: { facts: CopyFact[] }) {
  return (
    <section className="own-book-card" aria-labelledby="own-book-facts">
      <h2 id="own-book-facts" className="own-book-card__title">
        Про примірник
      </h2>
      <dl className="own-book-facts">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt>{fact.label}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** The private note: shown here, written in the edit form. Only the owner's projection carries it (§9). */
export function NoteCard({ note, onAdd }: { note: string | null; onAdd: () => void }) {
  return (
    <section className="own-book-card" aria-labelledby="own-book-note">
      <div className="own-book-card__head">
        <h2 id="own-book-note" className="own-book-card__title">
          Нотатка
        </h2>
        <span className="own-book-card__aside">
          <LockIcon aria-hidden="true" />
          Бачите лише ви
        </span>
      </div>
      {note === null ? (
        <div className="own-book-note own-book-note--empty">
          <p>Нотатки немає.</p>
          <button type="button" data-ui="button" className="own-book-text-button" onClick={onAdd}>
            Додати нотатку
          </button>
        </div>
      ) : (
        <p className="own-book-note">{note}</p>
      )}
    </section>
  )
}
