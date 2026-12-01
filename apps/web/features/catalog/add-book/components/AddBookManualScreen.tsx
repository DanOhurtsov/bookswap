'use client'

import { workDetailResponseSchema, type Visibility } from '@bookswap/shared'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { apiRequest } from '@/app/lib/api'
import { describeAddBookError } from '@/app/lib/catalog-errors'
import { useKeyedRequest } from '@/app/lib/use-keyed-request'
import { manualInitialFrom } from '../model/manual-form'
import { refineTargetOf } from '../model/refine-target'
import { backToSearchHref, RECORD_PARAM } from '../model/search-address-urls'
import type { QuickAddApi } from '../model/use-quick-add'
import { ManualAddForm } from './ManualAddForm'

type AddBookManualScreenProps = {
  quick: QuickAddApi
  /** `workId` of the address: "refine the edition" of an existing work, whose title is then fixed. */
  presetWorkId: string | null
  /**
   * This form's intent (`manualIntentOf`): its add slot, its draft's key and its screen key at once — a
   * confirmed add opens the library only while this very form is on screen.
   */
  intent: string
  /** The session's library visibility, read by each new form when it mounts (BS-79). */
  libraryVisibility: Visibility
  onAddAnother: () => void
}

/**
 * The manual form: a separate view of the same page, drawn from the canvas «Add Book Page NR» — two
 * columns with the preview on a desktop, one column on a tablet and a phone.
 */
export function AddBookManualScreen({
  quick,
  presetWorkId,
  intent,
  libraryVisibility,
  onAddAnother,
}: AddBookManualScreenProps) {
  const parameters = useSearchParams()
  const presetWork = useKeyedRequest(
    presetWorkId !== null ? `work:${presetWorkId}` : undefined,
    (signal) =>
      apiRequest(`/works/${encodeURIComponent(presetWorkId ?? '')}`, {
        schema: workDetailResponseSchema,
        signal,
      }),
  )
  const identities = [intent]
  const initial = manualInitialFrom(parameters)
  const backHref = backToSearchHref(parameters)
  const waitingForWork = presetWorkId !== null && presetWork.status !== 'ready'

  return (
    <main className="page canvas-theme manual-add">
      <nav className="manual-add__back" aria-label="Навігація">
        <Link href={backHref}>← До пошуку</Link>
      </nav>
      <header className="manual-add__head">
        <h1>Додати книжку вручну</h1>
        <p>Обов’язкова лише назва. Решту можна не знати — її можна уточнити пізніше.</p>
      </header>

      {presetWork.status === 'error' && (
        <div className="manual-notice manual-notice--error" role="alert">
          <p>{describeAddBookError(presetWork.error)}</p>
        </div>
      )}
      {waitingForWork && presetWork.status === 'loading' && (
        <p className="manual-add__pending" role="status">
          Читаю твір…
        </p>
      )}

      {!waitingForWork && (
        <ManualAddForm
          // Another form is another draft: nothing typed for one intent is shown under another.
          key={intent}
          initial={initial}
          {...(presetWorkId !== null && presetWork.status === 'ready'
            ? {
                presetWork: {
                  id: presetWorkId,
                  title: presetWork.value.work.title,
                  authors: presetWork.value.authors.map((author) => author.name),
                },
              }
            : {})}
          libraryVisibility={libraryVisibility}
          slot={quick.slotFor(identities)}
          cancelHref={backHref}
          onSubmit={(target, copy) => {
            quick.add({
              identities,
              entryMethod: 'MANUAL',
              copy,
              // Opened from an external record: the record's identity travels while its values are unchanged.
              target: refineTargetOf(target, initial, parameters.get(RECORD_PARAM)),
              screen: intent,
            })
          }}
          onRetry={() => {
            quick.retry(identities)
          }}
          onUseExistingEdition={(editionId, copy) => {
            quick.add({
              identities,
              entryMethod: 'MANUAL',
              copy,
              target: { kind: 'EXISTING_EDITION', editionId },
              screen: intent,
            })
          }}
          onAddAnother={onAddAnother}
        />
      )}
    </main>
  )
}
