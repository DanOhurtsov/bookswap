'use client'

import { useId, useState, type ReactNode } from 'react'
import type {
  Edition,
  Translation,
  TranslationPatchRequest,
  Work,
  WorkAuthor,
  WorkPatchRequest,
} from '@bookswap/shared'
import type { WorkReloadOutcome } from '@/app/lib/use-catalog'
import {
  TranslationCorrectionForm,
  WorkCorrectionForm,
  patchTranslation,
  useCatalogCorrection,
  type CatalogCorrection,
  type WorkCorrectionEntity,
} from '@/features/catalog/correction/index.client'
import {
  originalRow,
  translationRow,
  translationsCount,
  type TextFriends,
  type TextRowView,
} from '../model/work-view'

type WorkTextsProps = {
  work: Work
  authors: WorkAuthor[]
  translations: readonly Translation[]
  editions: readonly Edition[]
  canEditWork: boolean
  editableTranslationIds: readonly string[]
  /** `undefined` until «У друзів» has answered. */
  friendsByText: TextFriends | undefined
  /** Owned by the page: the header shows a confirmed save of the work too. */
  workCorrection: CatalogCorrection<WorkPatchRequest, WorkCorrectionEntity>
  reload: () => Promise<WorkReloadOutcome>
}

/**
 * «Оригінал і переклади»: the original first, then each translation (§10.3 — with no numeric rank on a
 * cold start, the structured facts are shown, not opinions). The work's own correction lives at the
 * foot of this card, for those `viewerCapabilities` allows — the API stays the permission boundary.
 */
export function WorkTexts({
  work,
  authors,
  translations,
  editions,
  canEditWork,
  editableTranslationIds,
  friendsByText,
  workCorrection,
  reload,
}: WorkTextsProps) {
  const headingId = useId()
  const [isCorrecting, setCorrecting] = useState(false)

  return (
    <section className="work-card" aria-labelledby={headingId}>
      <div className="work-card__head">
        <h2 id={headingId}>Оригінал і переклади</h2>
        {translations.length > 0 && (
          <span className="work-card__count">{translationsCount(translations.length)}</span>
        )}
      </div>

      <ul className="work-rows">
        <TextRow view={originalRow(work, editions, friendsByText)} />
        {translations.map((translation) => (
          <TranslationRow
            key={translation.id}
            translation={translation}
            friendsByText={friendsByText}
            canEdit={editableTranslationIds.includes(translation.id)}
            reload={reload}
          />
        ))}
      </ul>

      {translations.length === 0 && (
        <p className="work-card__muted">Перекладів не додано — твір є лише мовою оригіналу.</p>
      )}

      {canEditWork &&
        (isCorrecting ? (
          <div className="work-card__form">
            <WorkCorrectionForm
              work={work}
              authors={authors}
              correction={workCorrection}
              reload={reload}
              onClose={() => {
                setCorrecting(false)
              }}
            />
          </div>
        ) : (
          <button
            type="button"
            className="work-link-button"
            onClick={() => {
              setCorrecting(true)
            }}
          >
            Виправити дані твору
          </button>
        ))}
    </section>
  )
}

/**
 * Owns its own `useCatalogCorrection` so a confirmed save for THIS translation keeps showing — in the
 * row AND after the form closes — even through a failed background refresh.
 */
function TranslationRow({
  translation: freshTranslation,
  friendsByText,
  canEdit,
  reload,
}: {
  translation: Translation
  friendsByText: TextFriends | undefined
  canEdit: boolean
  reload: () => Promise<WorkReloadOutcome>
}) {
  const correction = useCatalogCorrection<TranslationPatchRequest, Translation>({
    mutationKey: ['translation-patch', freshTranslation.id],
    mutationFn: (body) => patchTranslation(freshTranslation.id, body),
    reload,
    revisionOf: (entity) => entity.revision,
    entityId: freshTranslation.id,
  })
  const translation = correction.resolve(freshTranslation)
  const [isEditing, setEditing] = useState(false)
  const view = translationRow(translation, friendsByText)

  return (
    <TextRow view={view}>
      {canEdit &&
        (isEditing ? (
          <div className="work-row__form">
            <TranslationCorrectionForm
              translation={translation}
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
            Виправити переклад
          </button>
        ))}
    </TextRow>
  )
}

function TextRow({ view, children }: { view: TextRowView; children?: ReactNode }) {
  return (
    <li className="work-row">
      <span className="work-row__text">
        <span className="work-row__title">
          {view.language}
          {view.isOriginal && <span className="work-row__original">Оригінал</span>}
        </span>
        <span className="work-row__line">{view.line}</span>
        {view.notes !== null && <span className="work-row__line">{view.notes}</span>}
      </span>
      {view.friends !== undefined && (
        <span className="work-row__friends" data-has-friends={view.friends.hasFriends}>
          {view.friends.text}
        </span>
      )}
      {children}
    </li>
  )
}
