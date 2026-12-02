'use client'

import { useState, type FormEvent, type ReactNode } from 'react'
import { CONDITION, type OwnCopy } from '@bookswap/shared'
import { TextAreaField, TextField } from '@/components/Form/FormFields'
import { FormStatus } from '@/components/Form/FormStatus'
import { useToastManager } from '@/components/ui/toast'
import { CONDITION_LABELS } from '@/app/lib/labels'
import { useCopyDraft } from '@/features/library/own-library/index.client'
import { parseNoteDraft } from '../model/note-draft'
import { VISIBILITY_CHOICES } from '../model/own-book-view'
import type { CopySave } from '../model/use-own-book'
import { OwnBookDialog } from './OwnBookDialog'

const CONDITION_CHOICES = CONDITION.map((value) => ({ value, label: CONDITION_LABELS[value] }))

type EditCopyDialogProps = {
  copy: OwnCopy
  open: boolean
  save: CopySave
  onClose: () => void
}

/**
 * Canvas «Редагувати примірник»: the copy's condition, who sees it, the private note and the day it
 * came. One `PATCH /me/library/:id`, the same body the shelf's form sends.
 */
export function EditCopyDialog({ copy, open, save, onClose }: EditCopyDialogProps) {
  return (
    <OwnBookDialog title="Редагувати примірник" open={open} locked={save.pending} onClose={onClose}>
      {/* Mounted per opening: the draft starts from the copy as it is now, not as it was last time. */}
      {open && <EditCopyForm copy={copy} save={save} onClose={onClose} />}
    </OwnBookDialog>
  )
}

function EditCopyForm({ copy, save, onClose }: Omit<EditCopyDialogProps, 'open'>) {
  const draft = useCopyDraft(copy)
  const toasts = useToastManager()
  const [noteError, setNoteError] = useState<string>()

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault()

    // The note's one breakable rule is its length; this says it in words, before any request.
    const note = parseNoteDraft(draft.note)

    setNoteError(note.ok ? undefined : note.message)

    if (!note.ok) return

    const body = draft.submit()

    if (body === undefined) return

    if (await save.save(body)) {
      toasts.add({ title: 'Зміни збережено' })
      onClose()
    }
  }

  return (
    <form className="own-book-form" onSubmit={(event) => void submit(event)} noValidate>
      <Choices
        legend="Стан"
        name="own-book-condition"
        choices={CONDITION_CHOICES}
        value={draft.condition}
        onChange={draft.setCondition}
      />

      <Choices
        legend="Кому показувати"
        name="own-book-visibility"
        choices={VISIBILITY_CHOICES}
        value={draft.visibility}
        onChange={draft.setVisibility}
        hint="Лише для цього примірника."
      />

      <TextAreaField
        id="own-book-edit-note"
        label="Нотатка"
        hint="Видно лише вам."
        rows={3}
        placeholder="Наприклад, підпис автора на титулі"
        value={draft.note}
        error={noteError ?? draft.errors.note}
        onChange={(event) => {
          draft.setNote(event.target.value)
        }}
      />

      <TextField
        id="own-book-edit-acquired"
        label="Коли зʼявилася"
        hint="Необовʼязково."
        type="date"
        value={draft.acquiredAt}
        error={draft.errors.acquiredAt}
        onChange={(event) => {
          draft.setAcquiredAt(event.target.value)
        }}
      />

      <FormStatus error={save.error} />

      <div className="own-book-dialog__actions">
        <button
          type="button"
          data-ui="button"
          className="own-book-button"
          disabled={save.pending}
          onClick={onClose}
        >
          Скасувати
        </button>
        <button
          type="submit"
          data-ui="button"
          className="own-book-button own-book-button--primary"
          disabled={save.pending}
          aria-busy={save.pending}
        >
          {save.pending ? 'Зберігаю…' : 'Зберегти'}
        </button>
      </div>
    </form>
  )
}

type ChoicesProps<TValue extends string> = {
  legend: string
  name: string
  choices: readonly { value: TValue; label: string }[]
  value: TValue
  onChange: (value: TValue) => void
  hint?: ReactNode
}

/** A short closed list as the canvas pills: native radios, so arrows and the form name them. */
function Choices<TValue extends string>({
  legend,
  name,
  choices,
  value,
  onChange,
  hint,
}: ChoicesProps<TValue>) {
  return (
    <fieldset className="own-book-choices">
      <legend>{legend}</legend>
      <div className="own-book-choices__list">
        {choices.map((choice) => (
          <label key={choice.value} className="own-book-pill">
            <input
              type="radio"
              name={name}
              value={choice.value}
              checked={value === choice.value}
              onChange={() => {
                onChange(choice.value)
              }}
            />
            {choice.label}
          </label>
        ))}
      </div>
      {hint !== undefined && <p className="own-book-choices__hint">{hint}</p>}
    </fieldset>
  )
}
