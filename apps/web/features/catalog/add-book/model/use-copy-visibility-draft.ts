'use client'

import type { Condition, QuickAddCopy, Visibility } from '@bookswap/shared'
import { useState } from 'react'
import {
  copyFieldView,
  initialCopyVisibility,
  rejectedOperationOf,
  type ChosenCopyField,
  type ChosenCopyValue,
  type CopyVisibilityView,
  type SentCopyFieldView,
} from './copy-visibility'
import type { QuickAddSlot } from './quick-add-slots'

export type CopyVisibilityDraft = CopyVisibilityView & {
  /** Changes only this form's draft — never the profile. Ignored while an operation is locked. */
  change: (visibility: Visibility) => void
  /** What every add from this form sends as `copy`: the shown visibility, always explicit. */
  copy: QuickAddCopy
}

export type CopyConditionDraft = SentCopyFieldView<Condition> & {
  /** Changes only this form's draft. Ignored while an operation is locked. */
  change: (condition: Condition) => void
  /** What every add from this form sends as `copy.condition`: the shown condition, always explicit. */
  condition: Condition
}

interface Choice<T> {
  value: T
  /** The rejected operation this choice was made after: its sent value no longer shows. */
  madeAfter?: string
}

/**
 * The new copy's «Кому показувати» in a full add form (BS-79).
 *
 * Initialized ONCE, when the form mounts, from the library visibility the authenticated session holds at
 * that moment: a later profile update does not reset it, touched or not. A new form (a new intent, another
 * user) is a new mount and reads the preference anew. Mount it below the session guard.
 *
 * After a rejection the selector shows what the rejected operation was sent with until the person changes it
 * (`copyFieldView`) — derived from the slot, so a restored operation that is rejected at once needs no
 * effect or state sync to give its choice back.
 */
export function useCopyVisibilityDraft(
  libraryVisibility: Visibility,
  slot: QuickAddSlot | undefined,
): CopyVisibilityDraft {
  const { view, change, sent } = useChosenCopyField(
    'visibility',
    () => initialCopyVisibility(libraryVisibility),
    slot,
  )

  return { ...view, change, copy: { visibility: sent } }
}

/**
 * The new copy's «Стан примірника» in «Уточнити дані»: the server's own default (`GOOD`) shown chosen, so what
 * is sent is what the person sees. A pending or unknown operation — also one restored after a reload, whose
 * form mounted anew with the default — shows the condition it was SENT with, like the visibility.
 */
export function useCopyConditionDraft(slot: QuickAddSlot | undefined): CopyConditionDraft {
  const { view, change, sent } = useChosenCopyField('condition', () => 'GOOD', slot)

  return { ...view, change, condition: sent }
}

/** One chosen field's draft: the mechanism both drafts above share (see `copyFieldView`). */
function useChosenCopyField<F extends ChosenCopyField>(
  field: F,
  initial: () => ChosenCopyValue<F>,
  slot: QuickAddSlot | undefined,
): {
  view: SentCopyFieldView<ChosenCopyValue<F>>
  change: (value: ChosenCopyValue<F>) => void
  sent: ChosenCopyValue<F>
} {
  const [choice, setChoice] = useState<Choice<ChosenCopyValue<F>>>(() => ({ value: initial() }))
  const view = copyFieldView(slot, field, choice.value, choice.madeAfter)
  const madeAfter = rejectedOperationOf(slot)

  return {
    view,
    change: (value) => {
      if (!view.isLocked) setChoice(madeAfter === undefined ? { value } : { value, madeAfter })
    },
    // While locked nothing new is sent: a retry resends the operation's own frozen request.
    sent: view.isLocked ? choice.value : view.value,
  }
}
