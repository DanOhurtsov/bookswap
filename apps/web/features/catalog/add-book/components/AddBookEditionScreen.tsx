'use client'

import type {
  Edition,
  EditionPatchRequest,
  Visibility,
  WorkDetailResponse,
  WorkPatchRequest,
} from '@bookswap/shared'
import { LoaderCircleIcon } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useId, useState } from 'react'
import { useWork, type WorkReloadOutcome } from '@/app/lib/use-catalog'
import { BookCover } from '@/components/BookCover'
import { cn } from '@/lib/utils'
import {
  EditionCorrectionForm,
  WorkCorrectionForm,
  patchEdition,
  patchWork,
  useCatalogCorrection,
  type WorkCorrectionEntity,
} from '@/features/catalog/correction/index.client'
import { editionAddState, useLibraryCheck, type LibraryCheckApi } from '../model/edition-ownership'
import { editionChoice, workSummary } from '../model/edition-refine-view'
import { identitiesOf } from '../model/quick-add-identities'
import { backToSearchHref, manualFormHref } from '../model/search-address-urls'
import { useCopyConditionDraft, useCopyVisibilityDraft } from '../model/use-copy-visibility-draft'
import {
  useEditionArrival,
  useEditionSwitch,
  type EditionArrival,
} from '../model/use-edition-switch'
import type { QuickAddApi } from '../model/use-quick-add'
import { CopyConditionField } from './CopyConditionField'
import { CopyVisibilitySection } from './CopyVisibilitySection'
import { QuickAddActions } from './QuickAddActions'
import { ghostButtonClass } from './screen-styles'

type AddBookEditionScreenProps = {
  quick: QuickAddApi
  editionId: string
  workId: string
  /** This screen's key: its confirmed add opens the library while it is still on screen. */
  screen: string | undefined
  /** The session's library visibility: the new copy's initial «Кому показувати» (BS-79). */
  libraryVisibility: Visibility
}

/**
 * «Уточнити дані» of an edition that is already in the catalog (BS-114). Adding creates only the person's
 * copy of THIS edition — never a second work, author or edition. Shared metadata changes only through
 * the catalog's own corrections, each an explicit save with its permission, revision and audit.
 */
export function AddBookEditionScreen({
  quick,
  editionId,
  workId,
  screen,
  libraryVisibility,
}: AddBookEditionScreenProps) {
  const parameters = useSearchParams()
  const arrival = useEditionArrival()
  // One read for the screen, not per edition: the form below remounts on every edition chosen.
  const library = useLibraryCheck()
  const { state, reload } = useWork(workId)
  const edition =
    state.status === 'ready'
      ? state.detail.editions.find((candidate) => candidate.id === editionId)
      : undefined

  const backHref = backToSearchHref(parameters)

  return (
    <main className="page canvas-theme add-edition">
      <nav className="add-back" aria-label="Навігація">
        <Link href={backHref}>← До пошуку</Link>
      </nav>
      <header className="add-head">
        <p className="add-head__step">Крок 2 з 2</p>
        <h1>Уточнити дані</h1>
        <p>Перевірте дані книжки перед додаванням до бібліотеки.</p>
      </header>

      {state.status === 'loading' && (
        <p className="add-panel add-panel--row" role="status">
          <LoaderCircleIcon aria-hidden="true" className="manual-spin" />
          Завантажуємо видання…
        </p>
      )}
      {state.status === 'error' && (
        <p className="add-panel add-panel--error" role="alert">
          {state.message}
        </p>
      )}
      {state.status === 'ready' && edition === undefined && (
        <div className="add-panel" role="alert">
          <p className="add-panel__title">Цього видання вже немає в каталозі</p>
          <p>Можливо, його об’єднали з іншим. Поверніться до пошуку й виберіть книжку ще раз.</p>
          <Link href={backHref} className="manual-button manual-button--primary">
            До пошуку
          </Link>
        </div>
      )}
      {state.status === 'ready' && edition !== undefined && (
        <EditionRefineForm
          // Another edition is another add intent: its own draft, read from the current preference.
          key={edition.id}
          detail={state.detail}
          edition={edition}
          reload={reload}
          quick={quick}
          screen={screen}
          libraryVisibility={libraryVisibility}
          backHref={backHref}
          arrival={arrival}
          library={library}
        />
      )}
    </main>
  )
}

type EditionRefineFormProps = {
  detail: WorkDetailResponse
  edition: Edition
  reload: () => Promise<WorkReloadOutcome>
  quick: QuickAddApi
  screen: string | undefined
  libraryVisibility: Visibility
  /** «Скасувати»: the search this screen was opened from. */
  backHref: string
  /** Survives this form's remount on another edition: the new form focuses the radio that was chosen. */
  arrival: EditionArrival
  /** The person's library: whether THIS edition is already there decides «Додати» or «ще один примірник». */
  library: LibraryCheckApi
}

/**
 * Below the loading guard: the corrections need a known work and edition. They are owned here, not by
 * the closable forms, so a confirmed save keeps showing after its form closes (as on the work page).
 */
function EditionRefineForm({
  detail,
  edition: freshEdition,
  reload,
  quick,
  screen,
  libraryVisibility,
  backHref,
  arrival,
  library,
}: EditionRefineFormProps) {
  const parameters = useSearchParams()
  const editionSwitch = useEditionSwitch(freshEdition.id, arrival)
  const workCorrection = useCatalogCorrection<WorkPatchRequest, WorkCorrectionEntity>({
    mutationKey: ['work-patch', detail.work.id],
    mutationFn: (body) => patchWork(detail.work.id, body),
    reload,
    revisionOf: (entity) => entity.work.revision,
    entityId: detail.work.id,
  })
  const editionCorrection = useCatalogCorrection<EditionPatchRequest, Edition>({
    mutationKey: ['edition-patch', freshEdition.id],
    mutationFn: (body) => patchEdition(freshEdition.id, body),
    reload,
    revisionOf: (entity) => entity.revision,
    entityId: freshEdition.id,
  })
  const { work, authors } = workCorrection.resolve({ work: detail.work, authors: detail.authors })
  const edition = editionCorrection.resolve(freshEdition)
  const [correcting, setCorrecting] = useState<'work' | 'edition'>()
  const headingId = useId()
  // The same slot as the edition's card on the search: one state, one operation, wherever it is pressed.
  const identities = identitiesOf({ edition: freshEdition })
  const slot = quick.slotFor(identities)
  const visibility = useCopyVisibilityDraft(libraryVisibility, slot)
  const condition = useCopyConditionDraft(slot)
  // The search page this screen came from may never have listed this edition: the library decides.
  const { owned, held } = editionAddState(slot, library.check, freshEdition.id)
  const canEditWork = detail.viewerCapabilities?.canEditWork === true
  const canEditEdition = detail.viewerCapabilities?.editableEditionIds.includes(edition.id) === true
  // An open correction may hold unsaved input: the add would leave the page and lose it silently.
  const blocked = correcting !== undefined || workCorrection.isSaving || editionCorrection.isSaving
  // The other way round too: while this add is in flight or unresolved, its success may still open the
  // library, so no correction may start — its draft would be lost the same way. A rejection frees it.
  const adding = slot?.status === 'pending' || slot?.status === 'unknown'
  const addingHintId = `${headingId}-adding`
  // Until a chosen edition reaches the address this form still adds its own: no add, correction or exit.
  const { switching } = editionSwitch
  // Leaving this add for another edition, or for a new one by hand: not while this add is unresolved,
  // not away from an open correction, and not while another such move is already on its way.
  const leaveLocked = adding || blocked || switching
  const summary = workSummary(work)
  const authorNames = authors.map((author) => author.name).join(', ')

  function startCorrecting(which: 'work' | 'edition'): void {
    if (!adding && !switching) setCorrecting(which)
  }

  return (
    <>
      <p className="add-edition__note">
        Це видання вже є в каталозі BookSwap. «Додати до бібліотеки» додасть лише ваш примірник
        цього видання.
        {(canEditWork || canEditEdition) &&
          ' Виправлення даних твору чи видання змінюють спільний каталог — їх побачить кожен, хто відкриє цю книжку.'}
      </p>

      <section className="add-card add-edition__work" aria-labelledby={`${headingId}-work`}>
        <div className="add-edition__work-head">
          <BookCover url={edition.coverUrl} alt={`Обкладинка «${work.title}»`} />
          <div className="add-edition__work-text">
            <h2 id={`${headingId}-work`}>{work.title}</h2>
            {authorNames !== '' && <p className="add-edition__authors">{authorNames}</p>}
            {summary !== undefined && <p className="add-edition__meta">{summary}</p>}
            {canEditWork && correcting === undefined && (
              <CorrectButton
                label="Виправити дані твору"
                isLocked={adding || switching}
                lockedHintId={adding ? addingHintId : undefined}
                onClick={() => {
                  startCorrecting('work')
                }}
              />
            )}
          </div>
        </div>
        {correcting === 'work' && (
          <WorkCorrectionForm
            work={work}
            authors={authors}
            correction={workCorrection}
            reload={reload}
            onClose={() => {
              setCorrecting(undefined)
            }}
          />
        )}
      </section>

      <section className="add-card add-edition__editions" aria-labelledby={`${headingId}-editions`}>
        <fieldset className="add-edition__options" disabled={leaveLocked}>
          <legend id={`${headingId}-editions`}>Яке у вас видання?</legend>
          {detail.editions.map((candidate) => {
            const choice = editionChoice(candidate.id === edition.id ? edition : candidate)

            return (
              <label key={choice.id} className="add-edition__option">
                <input
                  ref={
                    candidate.id === editionSwitch.chosenId ? editionSwitch.chosenRadio : undefined
                  }
                  type="radio"
                  name={`${headingId}-edition`}
                  checked={candidate.id === editionSwitch.chosenId}
                  onChange={() => {
                    editionSwitch.choose(candidate)
                  }}
                />
                <span>
                  <span className="add-edition__option-title">{choice.title}</span>
                  {choice.details !== undefined && (
                    <span className="add-edition__option-details">{choice.details}</span>
                  )}
                </span>
              </label>
            )
          })}
        </fieldset>
        {canEditEdition && correcting === undefined && (
          <CorrectButton
            label="Виправити дані видання"
            isLocked={adding || switching}
            lockedHintId={adding ? addingHintId : undefined}
            onClick={() => {
              startCorrecting('edition')
            }}
          />
        )}
        {correcting === 'edition' && (
          <EditionCorrectionForm
            edition={edition}
            translations={detail.translations}
            correction={editionCorrection}
            reload={reload}
            onClose={() => {
              setCorrecting(undefined)
            }}
          />
        )}
        <Link
          className={cn('add-link', 'aria-disabled:cursor-not-allowed aria-disabled:opacity-60')}
          href={manualFormHref(new URLSearchParams({ workId: work.id }), parameters)}
          // The same guard as the radios: a link stays focusable, so it is held here, not removed.
          aria-disabled={leaveLocked}
          onClick={(event) => {
            if (leaveLocked) event.preventDefault()
          }}
        >
          Мого видання немає — додати вручну
        </Link>
      </section>

      <CopyVisibilitySection visibility={visibility} className="add-card">
        <CopyConditionField
          value={condition.value}
          isLocked={condition.isLocked}
          onChange={condition.change}
        />
      </CopyVisibilitySection>

      {adding && (canEditWork || canEditEdition) && (
        <p id={addingHintId} className="add-edition__hint">
          Виправлення недоступні, поки не завершиться додавання.
        </p>
      )}
      {blocked && (
        <p className="add-edition__hint">
          Щоб додати книжку, спершу збережіть або закрийте виправлення.
        </p>
      )}
      {held?.status === 'checking' && (
        <p className="add-edition__hint" role="status">
          Перевіряю, чи є це видання у вашій бібліотеці…
        </p>
      )}
      {held?.status === 'failed' && (
        <div className="alert alert--error" role="alert">
          <p className="m-0">
            Не вдалося перевірити, чи є це видання у вашій бібліотеці. {held.message}
          </p>
          <button
            type="button"
            data-ui="button"
            className={ghostButtonClass}
            onClick={library.retry}
          >
            Спробувати ще раз
          </button>
        </div>
      )}
      <div className="add-edition__actions">
        <QuickAddActions
          slot={slot}
          owned={owned}
          // Not known to be absent from the library is not absent: no first copy until the library says so.
          isBlocked={blocked || switching || held !== undefined}
          onAdd={(additional) => {
            quick.add({
              identities,
              entryMethod: 'MANUAL',
              copy: { ...visibility.copy, condition: condition.condition },
              target: { kind: 'EXISTING_EDITION', editionId: freshEdition.id },
              additional,
              ...(screen === undefined ? {} : { screen }),
            })
          }}
          onRetry={() => {
            quick.retry(identities)
          }}
        >
          <Link
            href={backHref}
            className="manual-button manual-button--secondary add-edition__cancel"
          >
            Скасувати
          </Link>
        </QuickAddActions>
      </div>
    </>
  )
}

type CorrectButtonProps = {
  label: string
  /** An add of this edition is unresolved, or another edition is on its way: focusable, opens nothing. */
  isLocked: boolean
  /** The note that says why, read with the button while it is locked; none while an edition switches. */
  lockedHintId: string | undefined
  onClick: () => void
}

function CorrectButton({ label, isLocked, lockedHintId, onClick }: CorrectButtonProps) {
  return (
    <p className="m-0">
      <button
        type="button"
        data-ui="button"
        className={cn('add-link', 'aria-disabled:cursor-not-allowed aria-disabled:opacity-60')}
        aria-disabled={isLocked}
        {...(isLocked && lockedHintId !== undefined ? { 'aria-describedby': lockedHintId } : {})}
        onClick={onClick}
      >
        {label}
      </button>
    </p>
  )
}
