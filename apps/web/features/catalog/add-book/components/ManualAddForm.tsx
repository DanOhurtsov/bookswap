'use client'

import type { QuickAddCopy, QuickAddManualTarget, Visibility } from '@bookswap/shared'
import { CheckIcon, CircleAlertIcon, LoaderCircleIcon } from 'lucide-react'
import Link from 'next/link'
import { useMediaQuery } from '@/app/lib/use-media-query'
import { Button } from '@/components/ui/button'
import {
  manualErrorCount,
  manualErrorSummary,
  manualPreviewOf,
  type ManualPresetWork,
} from '../model/manual-form-view'
import type { ManualFormValues } from '../model/manual-form'
import type { QuickAddSlot } from '../model/quick-add-slots'
import { useCopyVisibilityDraft } from '../model/use-copy-visibility-draft'
import { useIsbnAutofill } from '../model/use-isbn-autofill'
import { useManualDraft, type ManualDraft } from '../model/use-manual-draft'
import { CopyVisibilitySection } from './CopyVisibilitySection'
import { ManualBookSection } from './ManualBookSection'
import { ManualEditionSection } from './ManualEditionSection'
import { ManualPreview } from './ManualPreview'

/** The preview stands beside the form only where both fit: the tablet and the phone get one column. */
const WIDE = '(min-width: 64rem)'

type ManualAddFormProps = {
  initial: ManualFormValues
  /** Наявний твір («Уточнити видання», сторінка твору): назва не редагується, нового твору не буде. */
  presetWork?: ManualPresetWork & { id: string }
  /** The session's library visibility when this form mounts: the new copy's initial «Кому показувати». */
  libraryVisibility: Visibility
  slot: QuickAddSlot | undefined
  /** «Скасувати»: back to the search the form was opened from. */
  cancelHref: string
  onSubmit: (target: QuickAddManualTarget, copy: QuickAddCopy) => void
  /** Повтор ТІЄЇ САМОЇ операції після невизначеного результату. */
  onRetry: () => void
  onUseExistingEdition: (editionId: string, copy: QuickAddCopy) => void
  onAddAnother: () => void
}

function existingEditionIdOf(slot: QuickAddSlot | undefined): string | undefined {
  if (slot?.status !== 'rejected' || slot.code !== 'EDITION_ISBN_TAKEN') return undefined

  const details = slot.details

  return typeof details === 'object' &&
    details !== null &&
    'editionId' in details &&
    typeof details.editionId === 'string'
    ? details.editionId
    : undefined
}

/**
 * The one manual-add form (docs/plan/fast-book-add.md, §2.4): only the title is required; author, edition
 * language, ISBN and publishing details are optional, and the unknown stays unknown.
 *
 * «Додати до бібліотеки» is the one action that sends anything: it saves everything entered and the copy as
 * one operation. After an unknown outcome the fields are locked: the same operation is retried with
 * unchanged content, and no new one can start until the outcome is known. An unambiguous rejection returns
 * the form to editing with the same input. «Заповнити за ISBN» only reads, and locks the form while it does.
 *
 * «Кому показувати» (BS-79) is part of that input: every add from this form — «Додати наявне видання»
 * included — sends it explicitly, and it is locked with the rest while an operation is unresolved.
 */
export function ManualAddForm({
  initial,
  presetWork,
  libraryVisibility,
  slot,
  cancelHref,
  onSubmit,
  onRetry,
  onUseExistingEdition,
  onAddAnother,
}: ManualAddFormProps) {
  const draft = useManualDraft(initial, presetWork?.id)
  const visibility = useCopyVisibilityDraft(libraryVisibility, slot)
  const autofill = useIsbnAutofill(draft, presetWork !== undefined)
  const wide = useMediaQuery(WIDE)
  const pending = slot?.status === 'pending'
  const unknown = slot?.status === 'unknown'
  const locked = pending || unknown || autofill.isLoading
  const existingEditionId = existingEditionIdOf(slot)

  if (slot?.status === 'done') {
    return (
      <div className="manual-add__done" role="status">
        <span className="manual-add__done-icon" aria-hidden="true">
          <CheckIcon />
        </span>
        <p>Книжку додано до вашої бібліотеки.</p>
        <Button
          type="button"
          variant="unstyled"
          className="manual-button manual-button--secondary"
          onClick={onAddAnother}
        >
          Додати ще одну книжку
        </Button>
      </div>
    )
  }

  return (
    <div className="manual-add__layout">
      <form
        className="manual-add__form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()

          if (locked) return

          const target = draft.submit()

          if (target !== undefined) onSubmit(target, visibility.copy)
        }}
      >
        {existingEditionId !== undefined && (
          <div className="manual-notice manual-notice--warn" role="alert">
            <p className="manual-notice__title">Видання з таким ISBN уже є в каталозі BookSwap.</p>
            <p>Додайте собі наявне видання або змініть ISBN.</p>
            <Button
              type="button"
              variant="unstyled"
              className="manual-button manual-button--primary"
              disabled={locked}
              onClick={() => {
                onUseExistingEdition(existingEditionId, visibility.copy)
              }}
            >
              Додати наявне видання
            </Button>
          </div>
        )}

        <ManualErrorSummary draft={draft} />

        {slot?.status === 'rejected' && existingEditionId === undefined && (
          <div className="manual-notice manual-notice--error" role="alert">
            <p className="manual-notice__title">Не вдалося додати книжку</p>
            <p>{slot.message}</p>
          </div>
        )}

        {unknown && (
          <div className="manual-notice manual-notice--warn" role="alert">
            <p className="manual-notice__title">Не вдалося підтвердити додавання.</p>
            <p>Книжку не буде додано вдруге — перевірте ще раз.</p>
          </div>
        )}

        <fieldset disabled={locked} className="manual-add__fields">
          <ManualBookSection draft={draft} autofill={autofill} presetTitle={presetWork?.title} />
          <ManualEditionSection draft={draft} hasPresetWork={presetWork !== undefined} />
          <CopyVisibilitySection visibility={visibility} className="manual-add__card" />
        </fieldset>

        <div className="manual-add__actions">
          <Link href={cancelHref} className="manual-button manual-button--secondary">
            Скасувати
          </Link>
          {unknown ? (
            <Button
              type="button"
              variant="unstyled"
              className="manual-button manual-button--primary"
              onClick={onRetry}
            >
              Перевірити ще раз
            </Button>
          ) : (
            <Button
              type="submit"
              variant="unstyled"
              className="manual-button manual-button--primary"
              aria-disabled={locked}
              aria-busy={pending}
            >
              {pending && <LoaderCircleIcon aria-hidden="true" className="manual-spin" />}
              {pending ? 'Додаю…' : 'Додати до бібліотеки'}
            </Button>
          )}
        </div>
      </form>

      {wide && <ManualPreview preview={manualPreviewOf(draft.values, presetWork)} />}
    </div>
  )
}

/**
 * Above the form after a failed «Додати до бібліотеки»: how many fields to fix (each says what is wrong
 * under itself) and a form-level error that belongs to no field. It takes focus (`useManualDraft`).
 */
function ManualErrorSummary({ draft }: { draft: ManualDraft }) {
  const count = manualErrorCount(draft.errors)
  const formError = draft.errors.form

  if (count === 0 && formError === undefined) return null

  return (
    <div
      ref={(element) => {
        draft.registerSummary(element)
      }}
      className="manual-notice manual-notice--error manual-notice--summary"
      role="alert"
      tabIndex={-1}
    >
      <CircleAlertIcon aria-hidden="true" />
      <div>
        {count > 0 && <p className="manual-notice__title">{manualErrorSummary(count)}</p>}
        {formError !== undefined && <p>{formError}</p>}
      </div>
    </div>
  )
}
