'use client'

import Link from 'next/link'
import { useState } from 'react'
import {
  CONDITION,
  VISIBILITY,
  addCopyRequestSchema,
  copyResponseSchema,
  type Condition,
  type Edition,
  type Visibility,
} from '@bookswap/shared'
import { ApiRequestError, apiRequest, describeError } from '@/app/lib/api'
import { CONDITION_LABELS, VISIBILITY_LABELS } from '@/app/lib/labels'
import { validate, type FieldErrors } from '@/app/lib/validation'
import { SelectField, TextField, labelledOptions } from '@/components/Form/FormFields'
import { FormStatus } from '@/components/Form/FormStatus'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { initialCopyVisibility } from '@/features/catalog/add-book/index.client'
import { editionTitle } from '../model/work-view'

const CONDITION_OPTIONS = labelledOptions(CONDITION, CONDITION_LABELS)
const VISIBILITY_OPTIONS = labelledOptions(VISIBILITY, VISIBILITY_LABELS)

export const ADD_COPY_SUCCESS = 'Примірник додано до вашої бібліотеки.'

/** What the form keeps between openings. «Кому показувати» is not in it: each opening reads the profile. */
interface CopyDraft {
  editionId: string
  condition: Condition
  note: string
  acquiredAt: string
}

/** A new copy's form: no edition chosen yet (`open` picks the only one), a good copy, no note or date. */
const NEW_COPY: CopyDraft = { editionId: '', condition: 'GOOD', note: '', acquiredAt: '' }

type AddCopyProps = {
  workId: string
  editions: readonly Edition[]
  /** The session's library visibility at the moment the dialog opens. */
  libraryVisibility: Visibility
  onAdded: () => void
}

/**
 * «Додати собі» (canvas «Work Page upd»): the work's header action. A copy is always a copy of an
 * edition, so the canvas's one-click add opens the add-copy form — the edition (chosen already when the
 * work has one), the condition, «Кому показувати», a note and a date — and sends `POST /me/library` as
 * the edition cards did. With no edition yet, it leads to adding one.
 *
 * BS-79: every opening is a new add intent, so it reads the library visibility the session holds at that
 * moment; while the dialog is open a profile update does not reset the choice. The choice is sent
 * explicitly and never touches the profile. Mounted per viewer: another account never sees this draft.
 *
 * The rest of the draft outlives a cancel and a failed POST — a retry sends what was typed — and is
 * dropped once the copy is added: the next opening is the next copy, of an edition chosen anew.
 */
export function AddCopy({ workId, editions, libraryVisibility, onAdded }: AddCopyProps) {
  const [isOpen, setOpen] = useState(false)
  const [draft, setDraft] = useState<CopyDraft>(NEW_COPY)
  const [visibility, setVisibility] = useState(() => initialCopyVisibility(libraryVisibility))
  const [isPending, setPending] = useState(false)
  const [failure, setFailure] = useState<unknown>()
  const [added, setAdded] = useState<string>()
  const [errors, setErrors] = useState<FieldErrors>({})

  if (editions.length === 0) {
    return (
      <Link href={`/catalog/new?workId=${workId}`} className="work-button work-button--primary">
        <PlusIcon />
        Додати собі
      </Link>
    )
  }

  const only = editions.length === 1 ? editions[0] : undefined

  function open(): void {
    setVisibility(initialCopyVisibility(libraryVisibility))
    setDraft((current) => ({ ...current, editionId: only?.id ?? current.editionId }))
    setFailure(undefined)
    setAdded(undefined)
    setErrors({})
    setOpen(true)
  }

  async function submit(): Promise<void> {
    setFailure(undefined)

    const result = validate(addCopyRequestSchema, {
      editionId: draft.editionId,
      condition: draft.condition,
      visibility,
      note: draft.note.trim() === '' ? null : draft.note,
      acquiredAt: draft.acquiredAt === '' ? null : draft.acquiredAt,
    })

    if (!result.ok) {
      setErrors(result.errors)
      return
    }

    setErrors({})
    setPending(true)

    try {
      await apiRequest('/me/library', {
        method: 'POST',
        body: result.data,
        schema: copyResponseSchema,
      })

      setDraft(NEW_COPY)
      setAdded(ADD_COPY_SUCCESS)
      setOpen(false)
      onAdded()
    } catch (error) {
      setFailure(error instanceof ApiRequestError ? error : new Error(describeError(error)))
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <button type="button" className="work-button work-button--primary" onClick={open}>
        <PlusIcon />
        Додати собі
      </button>

      {added !== undefined && (
        <p role="status" className="work-head__added">
          {added}
        </p>
      )}

      <Dialog
        open={isOpen}
        onOpenChange={(next) => {
          if (!next && !isPending) setOpen(false)
        }}
      >
        <DialogContent showCloseButton={false} className="work-dialog">
          <DialogTitle className="work-dialog__title">Додати собі</DialogTitle>
          <DialogDescription className="work-dialog__description">
            Примірник ляже на вашу полицю. Видання — те, що стоїть у вас удома.
          </DialogDescription>

          <form
            className="form work-dialog__form"
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              void submit()
            }}
          >
            {only === undefined ? (
              <SelectField
                id={`edition-${workId}`}
                label="Видання"
                value={draft.editionId}
                placeholder="Оберіть видання"
                options={editions.map((edition) => ({
                  value: edition.id,
                  label: editionTitle(edition),
                }))}
                error={errors.editionId === undefined ? undefined : 'Оберіть видання'}
                disabled={isPending}
                onValueChange={(editionId) => {
                  setDraft((current) => ({ ...current, editionId }))
                }}
              />
            ) : (
              <p className="work-dialog__edition">
                <span>Видання</span>
                {editionTitle(only)}
              </p>
            )}

            <SelectField
              id={`condition-${workId}`}
              label="Стан примірника"
              value={draft.condition}
              options={CONDITION_OPTIONS}
              onValueChange={(condition) => {
                setDraft((current) => ({ ...current, condition }))
              }}
            />

            <SelectField
              id={`visibility-${workId}`}
              label="Кому показувати"
              value={visibility}
              options={VISIBILITY_OPTIONS}
              disabled={isPending}
              onValueChange={setVisibility}
            />

            <TextField
              id={`note-${workId}`}
              label="Нотатка"
              hint="Видно лише вам."
              value={draft.note}
              error={errors.note}
              onChange={(event) => {
                const note = event.target.value

                setDraft((current) => ({ ...current, note }))
              }}
            />

            <TextField
              id={`acquired-${workId}`}
              label="Коли зʼявилася"
              type="date"
              value={draft.acquiredAt}
              error={errors.acquiredAt}
              onChange={(event) => {
                const acquiredAt = event.target.value

                setDraft((current) => ({ ...current, acquiredAt }))
              }}
            />

            <FormStatus error={failure} />

            <div className="work-dialog__actions">
              <button
                type="button"
                className="work-button work-button--secondary"
                disabled={isPending}
                onClick={() => {
                  setOpen(false)
                }}
              >
                Скасувати
              </button>
              <button
                type="submit"
                className="work-button work-button--primary"
                disabled={isPending}
              >
                {isPending ? 'Додаю…' : 'Додати примірник'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}

function PlusIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}
