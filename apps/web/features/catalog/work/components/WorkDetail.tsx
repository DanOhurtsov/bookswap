'use client'

import { useId, useState } from 'react'
import type { Me, WorkDetailResponse, WorkPatchRequest } from '@bookswap/shared'
import type { WorkReloadOutcome } from '@/app/lib/use-catalog'
import type { WishlistController } from '@/app/lib/use-wishlist'
import { AuthorLine } from '@/components/BookParts'
import { ShelfCover } from '@/components/ShelfCover'
import { WishlistButton } from '@/components/WishList/WishListButton'
import {
  patchWork,
  useCatalogCorrection,
  type WorkCorrectionEntity,
} from '@/features/catalog/correction/index.client'
import {
  HoldersPanel,
  friendsByEdition,
  friendsByText,
  useWorkHolders,
} from '@/features/network/index.client'
import { WorkReadingStatus } from '@/features/reading-status/index.client'
import { foldedDescription, isLongDescription, workMetaLine } from '../model/work-view'
import { AddCopy } from './AddCopy'
import { WorkEditions } from './WorkEditions'
import { WorkBack } from './WorkBack'
import { WorkHistory } from './WorkHistory'
import { WorkTexts } from './WorkTexts'

type WorkDetailProps = {
  detail: WorkDetailResponse
  /** The id in the address — the history is read by it, as before the redesign. */
  routeWorkId: string
  user: Me
  wishlist: WishlistController
  reload: () => Promise<WorkReloadOutcome>
}

/**
 * The work, read. The sections stand in the canvas order of a narrow screen — status, friends, about,
 * editions, texts, history — and a wide one puts status, friends and history in the right column
 * (`.work-layout`), so the reading order is the narrow screen's on every width.
 */
export function WorkDetail({ detail, routeWorkId, user, wishlist, reload }: WorkDetailProps) {
  // Owned here — not inside the (closable) correction form — so the header and the author line keep
  // showing a confirmed save through a failed refresh or after the form closes (8e-3 follow-up).
  const workCorrection = useCatalogCorrection<WorkPatchRequest, WorkCorrectionEntity>({
    mutationKey: ['work-patch', detail.work.id],
    mutationFn: (body) => patchWork(detail.work.id, body),
    reload,
    revisionOf: (entity) => entity.work.revision,
    entityId: detail.work.id,
  })
  const holders = useWorkHolders(detail.work.id)
  const { translations, editions, viewerCapabilities } = detail
  const { work, authors } = workCorrection.resolve({ work: detail.work, authors: detail.authors })
  const groups = holders.state.status === 'ready' ? holders.state.data.groups : undefined

  return (
    <main className="page canvas-theme work-page">
      <WorkBack title={work.title} />

      <section className="work-head" aria-labelledby="work-title">
        <span className="work-head__cover">
          <ShelfCover
            bookId={work.id}
            url={null}
            title={work.title}
            authors={authors.map((author) => author.name).join(', ')}
          />
        </span>
        <div className="work-head__text">
          <h1 id="work-title">{work.title}</h1>
          <p className="work-head__authors">
            <AuthorLine authors={authors} />
          </p>
          <p className="work-head__meta">{workMetaLine(work, editions.length)}</p>
        </div>
        <div className="work-head__actions">
          <AddCopy
            // Keyed by viewer: another account never sees this one's add-copy draft.
            key={user.id}
            workId={work.id}
            editions={editions}
            libraryVisibility={user.libraryVisibility}
            onAdded={() => void reload()}
          />
          <WishlistButton work={work} authors={authors} wishlist={wishlist} />
        </div>
      </section>

      <div className="work-layout">
        <div className="work-layout__side">
          {/*
            Keyed by viewer AND canonical work: a different signed-in user or a merge redirect is a
            different private resource, so the old status (and any save still in flight) is dropped
            in the same render instead of lingering until a new GET lands.
          */}
          <WorkReadingStatus key={`${user.id}:${work.id}`} userId={user.id} workId={work.id} />
          <HoldersPanel
            holders={holders.state}
            reload={holders.reload}
            editions={editions}
            workTitle={work.title}
          />
        </div>

        <div className="work-layout__main">
          <WorkAbout description={work.description} />
          <WorkEditions
            workId={work.id}
            editions={editions}
            translations={translations}
            editableEditionIds={viewerCapabilities?.editableEditionIds ?? []}
            friendsByEdition={groups === undefined ? undefined : friendsByEdition(groups)}
            reload={reload}
          />
          <WorkTexts
            work={work}
            authors={authors}
            translations={translations}
            editions={editions}
            canEditWork={viewerCapabilities?.canEditWork === true}
            editableTranslationIds={viewerCapabilities?.editableTranslationIds ?? []}
            friendsByText={groups === undefined ? undefined : friendsByText(groups)}
            workCorrection={workCorrection}
            reload={reload}
          />
        </div>

        <div className="work-layout__after">
          <WorkHistory workId={routeWorkId} />
        </div>
      </div>
    </main>
  )
}

/** «Про книжку»: a long description folds under «Читати далі» and unfolds in place. */
function WorkAbout({ description }: { description: string | null }) {
  const headingId = useId()
  const textId = useId()
  const [isExpanded, setExpanded] = useState(false)
  const isLong = description !== null && isLongDescription(description)

  return (
    <section className="work-card" aria-labelledby={headingId}>
      <div className="work-card__head">
        <h2 id={headingId}>Про книжку</h2>
      </div>
      {description === null ? (
        <p className="work-card__muted">Опису ще немає.</p>
      ) : (
        <p id={textId} className="work-about__text">
          {isLong && !isExpanded ? foldedDescription(description) : description}
        </p>
      )}
      {isLong && (
        <button
          type="button"
          className="work-link-button"
          aria-expanded={isExpanded}
          aria-controls={textId}
          onClick={() => {
            setExpanded(!isExpanded)
          }}
        >
          {isExpanded ? 'Згорнути' : 'Читати далі'}
        </button>
      )}
    </section>
  )
}
