'use client'

import { useEffect, useRef, type RefObject } from 'react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import type { LeaveQuestion as Question, UnsavedChanges } from '../model/use-unsaved-changes'
import { PROFILE_ACTION } from './ProfileParts'

const LEAVING = { title: 'Вийти без збереження?', action: 'Вийти без збереження' } as const

/**
 * The wording follows why the form is being left (canvas, mobile edit boards; plan BS-148 H): a link
 * and the browser's «Назад» are both «leaving another way».
 */
const WORDS = {
  cancel: { title: 'Скасувати зміни?', action: 'Скасувати зміни' },
  leave: LEAVING,
  back: LEAVING,
} as const satisfies Record<Question['kind'], { title: string; action: string }>

const DANGER =
  'bg-(--canvas-danger-solid) text-white hover:bg-(--canvas-danger-solid-hover) active:bg-(--canvas-danger-solid-hover)'

/**
 * «Скасувати зміни?» / «Вийти без збереження?». The safe answer, «Продовжити редагування», takes the
 * focus; when the question closes, focus returns to «Скасувати» (`returnFocus`).
 *
 * - `inline` — desktop and tablet: a bar inside the form, above its buttons (canvas `alertdialog`);
 * - `sheet` — phone: a bottom sheet over the screen, modal.
 */
export function LeaveQuestion({
  look,
  unsaved,
  returnFocus,
}: {
  look: 'inline' | 'sheet'
  unsaved: UnsavedChanges
  returnFocus: RefObject<HTMLButtonElement | null>
}) {
  const keep = useRef<HTMLButtonElement>(null)
  const { question } = unsaved

  if (look === 'sheet') {
    const words = WORDS[question?.kind ?? 'cancel']

    return (
      <Sheet
        open={question !== null}
        onOpenChange={(open) => {
          if (!open) unsaved.keepEditing()
        }}
      >
        <SheetContent
          side="bottom"
          role="alertdialog"
          showCloseButton={false}
          initialFocus={keep}
          finalFocus={returnFocus}
          className="gap-2.5 rounded-t-2xl border-(--line) bg-(--canvas-surface) px-4 pt-3 pb-[max(2rem,env(safe-area-inset-bottom))] text-(--canvas-text)"
        >
          <span
            aria-hidden="true"
            className="mb-1.5 h-1 w-9 self-center rounded-full bg-(--canvas-field-border)"
          />
          <SheetTitle className="text-lg leading-[26px] font-semibold">{words.title}</SheetTitle>
          <SheetDescription className="mb-1.5 text-[15px] leading-[22px] text-(--canvas-muted)">
            Внесені зміни не збережуться.
          </SheetDescription>
          <Button
            type="button"
            className={cn('h-12 w-full text-base font-semibold', DANGER)}
            onClick={unsaved.discard}
          >
            {words.action}
          </Button>
          <Button
            ref={keep}
            type="button"
            variant="outline"
            className="h-12 w-full text-base font-semibold"
            onClick={unsaved.keepEditing}
          >
            Продовжити редагування
          </Button>
        </SheetContent>
      </Sheet>
    )
  }

  if (question === null) return null

  return (
    <InlineQuestion question={question} unsaved={unsaved} keep={keep} returnFocus={returnFocus} />
  )
}

function InlineQuestion({
  question,
  unsaved,
  keep,
  returnFocus,
}: {
  question: Question
  unsaved: UnsavedChanges
  keep: RefObject<HTMLButtonElement | null>
  returnFocus: RefObject<HTMLButtonElement | null>
}) {
  const words = WORDS[question.kind]

  // Focus in on open, back to «Скасувати» on close: a bar has no dialog to do it.
  useEffect(() => {
    keep.current?.focus()
    const back = returnFocus.current

    return () => {
      // Only when the form is still there: «Скасувати зміни» unmounts it with the page.
      if (back?.isConnected === true) back.focus()
    }
  }, [keep, returnFocus])

  return (
    <div
      role="alertdialog"
      aria-labelledby="profile-leave-title"
      aria-describedby="profile-leave-text"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-(--canvas-warning-subtle) py-3 pr-3 pl-4"
    >
      <p className="m-0 text-[15px] leading-[22px] font-semibold text-(--canvas-warning-text)">
        <span id="profile-leave-title">{words.title}</span>{' '}
        <span id="profile-leave-text">Внесене не збережеться.</span>
      </p>
      <span className="flex flex-wrap gap-2">
        <Button
          ref={keep}
          type="button"
          variant="outline"
          className={PROFILE_ACTION}
          onClick={unsaved.keepEditing}
        >
          Продовжити редагування
        </Button>
        <Button type="button" className={cn(PROFILE_ACTION, DANGER)} onClick={unsaved.discard}>
          {words.action}
        </Button>
      </span>
    </div>
  )
}
