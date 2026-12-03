import { visibilitySchema, type QuickAddCopy, type Visibility } from '@bookswap/shared'
import type { QuickAddSlot } from './quick-add-slots'

/**
 * BS-79: a full add form's «Кому показувати» starts from the person's library visibility. The session
 * contract (`meSchema`) already requires a valid value, so the fallback is defense at the boundary where
 * the form is initialized — a malformed session stays a session error, it is never accepted here.
 */
const FALLBACK_COPY_VISIBILITY: Visibility = 'FRIENDS'

export function initialCopyVisibility(libraryVisibility: unknown): Visibility {
  const parsed = visibilitySchema.safeParse(libraryVisibility)

  return parsed.success ? parsed.data : FALLBACK_COPY_VISIBILITY
}

/** The new copy's fields a full add form lets the person choose; a sent operation freezes them. */
export type ChosenCopyField = 'visibility' | 'condition'

export type ChosenCopyValue<F extends ChosenCopyField> = NonNullable<QuickAddCopy[F]>

export type SentCopyFieldView<T> =
  /** `''` — the operation on screen was sent without this field: the server decides. */
  { value: T | ''; isLocked: true } | { value: T; isLocked: false }

/**
 * What a chosen field of the new copy shows. While an operation is pending or unknown it shows the value
 * that operation was SENT with — also one restored after a reload — never the draft, so nothing on screen
 * suggests the operation could still change.
 *
 * After an unambiguous rejection the form is editable again and starts from what the rejected operation was
 * sent with. That matters for an operation restored after a reload: its form was mounted anew (from the
 * profile, or from the server's default) and never saw the choice (BS-79). Only once: `madeAfter` is the
 * rejected operation the person changed the draft after, and from then on the draft is theirs. An operation
 * sent without the field (the search dialog) gives nothing back, and the draft stays.
 */
export function copyFieldView<F extends ChosenCopyField>(
  slot: QuickAddSlot | undefined,
  field: F,
  draft: ChosenCopyValue<F>,
  madeAfter?: string,
): SentCopyFieldView<ChosenCopyValue<F>> {
  if (slot?.status === 'pending' || slot?.status === 'unknown') {
    return { value: slot.request.copy?.[field] ?? '', isLocked: true }
  }

  const rejected = rejectedOperationOf(slot)
  const sent = slot?.status === 'rejected' ? slot.request?.copy?.[field] : undefined

  if (rejected !== undefined && rejected !== madeAfter && sent !== undefined) {
    return { value: sent, isLocked: false }
  }

  return { value: draft, isLocked: false }
}

export type CopyVisibilityView = SentCopyFieldView<Visibility>

/** «Кому показувати» — see `copyFieldView`; without a visibility the server applies `strictest(…, FRIENDS)`. */
export function copyVisibilityView(
  slot: QuickAddSlot | undefined,
  draft: Visibility,
  madeAfter?: string,
): CopyVisibilityView {
  return copyFieldView(slot, 'visibility', draft, madeAfter)
}

/** The rejected operation a change of the draft is made after — see `copyVisibilityView`. */
export function rejectedOperationOf(slot: QuickAddSlot | undefined): string | undefined {
  return slot?.status === 'rejected' ? slot.operationId : undefined
}
