'use client'

import Link from 'next/link'
import { useId, useState } from 'react'
import type { Edition, EditionPatchRequest, Translation } from '@bookswap/shared'
import type { WorkReloadOutcome } from '@/app/lib/use-catalog'
import {
  EditionCorrectionForm,
  patchEdition,
  useCatalogCorrection,
} from '@/features/catalog/correction/index.client'
import { editionRow, editionsCount } from '../model/work-view'

type WorkEditionsProps = {
  workId: string
  editions: readonly Edition[]
  translations: Translation[]
  editableEditionIds: readonly string[]
  /** `undefined` until «У друзів» has answered. */
  friendsByEdition: ReadonlyMap<string, number> | undefined
  reload: () => Promise<WorkReloadOutcome>
}

/** «Видання»: what is printed of the work, each with how many friends have it. */
export function WorkEditions({
  workId,
  editions,
  translations,
  editableEditionIds,
  friendsByEdition,
  reload,
}: WorkEditionsProps) {
  const headingId = useId()

  return (
    <section className="work-card" aria-labelledby={headingId}>
      <div className="work-card__head">
        <h2 id={headingId}>Видання</h2>
        {editions.length > 0 && (
          <span className="work-card__count">{editionsCount(editions.length)}</span>
        )}
      </div>

      {editions.length === 0 ? (
        <p className="work-card__muted">
          Видань ще немає. Додайте своє — і зможете покласти примірник.
        </p>
      ) : (
        <ul className="work-rows">
          {editions.map((edition) => (
            <EditionRow
              key={edition.id}
              edition={edition}
              friendsByEdition={friendsByEdition}
              translations={translations}
              canEdit={editableEditionIds.includes(edition.id)}
              reload={reload}
            />
          ))}
        </ul>
      )}

      <Link href={`/catalog/new?workId=${workId}`} className="work-link-button">
        Немає вашого видання? Додати
      </Link>
    </section>
  )
}

type EditionRowProps = {
  edition: Edition
  friendsByEdition: ReadonlyMap<string, number> | undefined
  translations: Translation[]
  canEdit: boolean
  reload: () => Promise<WorkReloadOutcome>
}

/**
 * Owns its own `useCatalogCorrection`, so a confirmed save for THIS edition keeps showing — in the row
 * and after the form closes — even through a failed background refresh.
 */
function EditionRow({
  edition: freshEdition,
  friendsByEdition,
  translations,
  canEdit,
  reload,
}: EditionRowProps) {
  const correction = useCatalogCorrection<EditionPatchRequest, Edition>({
    mutationKey: ['edition-patch', freshEdition.id],
    mutationFn: (body) => patchEdition(freshEdition.id, body),
    reload,
    revisionOf: (entity) => entity.revision,
    entityId: freshEdition.id,
  })
  const edition = correction.resolve(freshEdition)
  // Drawn from the resolved edition: the row follows a confirmed correction too, not only the form.
  const view = editionRow(edition, friendsByEdition)
  const [isEditing, setEditing] = useState(false)

  return (
    <li className="work-row">
      <span className="work-row__text">
        <span className="work-row__title">{view.title}</span>
        {view.line !== '' && <span className="work-row__line">{view.line}</span>}
      </span>
      {view.friends !== undefined && (
        <span className="work-row__friends" data-has-friends={view.friends.hasFriends}>
          {view.friends.text}
        </span>
      )}

      {canEdit &&
        (isEditing ? (
          <div className="work-row__form">
            <EditionCorrectionForm
              edition={edition}
              translations={translations}
              correction={correction}
              reload={reload}
              onClose={() => {
                setEditing(false)
              }}
            />
          </div>
        ) : (
          <button
            type="button"
            className="work-link-button work-row__edit"
            onClick={() => {
              setEditing(true)
            }}
          >
            Виправити видання
          </button>
        ))}
    </li>
  )
}
