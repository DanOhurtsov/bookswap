'use client'

import type { QuickAddManualTarget } from '@bookswap/shared'
import { useLayoutEffect, useRef, useState } from 'react'
import {
  buildManualTarget,
  type ManualFieldErrors,
  type ManualFieldName,
  type ManualFormValues,
} from './manual-form'
import { manualExtraHasError } from './manual-form-view'

export interface ManualDraft {
  values: ManualFormValues
  /**
   * Nothing until the first «Додати до бібліотеки»; from then on the errors follow every change, so a
   * fixed field loses its message as it is typed and a newly broken one gains it.
   */
  errors: ManualFieldErrors
  change: <K extends ManualFieldName>(key: K, value: ManualFormValues[K]) => void
  /** Several fields at once — «Заповнити за ISBN». Never sends anything. */
  fill: (patch: Partial<ManualFormValues>) => void
  isExtraOpen: boolean
  setExtraOpen: (open: boolean) => void
  /** The error summary above the form: a failed «Додати до бібліотеки» moves focus there. */
  registerSummary: (element: HTMLElement | null) => void
  /**
   * «Додати до бібліотеки»: the target when the whole draft is valid. Otherwise `undefined`; the errors
   * show under their fields, «Додатково» opens around one of its own, and the summary takes focus.
   */
  submit: () => QuickAddManualTarget | undefined
}

function errorsOf(values: ManualFormValues, presetWorkId: string | undefined): ManualFieldErrors {
  const built = buildManualTarget(values, presetWorkId)

  return built.ok ? {} : built.errors
}

/**
 * The manual form's draft: plain fields bound straight to `values`. One hook owns the draft, when its
 * errors show and where focus goes after a failed submit — every submit must do all three together.
 */
export function useManualDraft(
  initial: ManualFormValues,
  presetWorkId: string | undefined,
): ManualDraft {
  const [values, setValues] = useState(initial)
  const [attempted, setAttempted] = useState(false)
  const [isExtraOpen, setExtraOpen] = useState(false)
  const summary = useRef<HTMLElement | null>(null)
  // Consumed by the dep-less layout effect below: the summary exists only after the render that shows
  // the errors has committed.
  const focusSummary = useRef(false)

  useLayoutEffect(() => {
    if (!focusSummary.current || summary.current === null) return

    focusSummary.current = false
    summary.current.focus()
  })

  return {
    values,
    errors: attempted ? errorsOf(values, presetWorkId) : {},
    change: (key, value) => {
      setValues((current) => ({ ...current, [key]: value }))
    },
    fill: (patch) => {
      setValues((current) => ({ ...current, ...patch }))
    },
    isExtraOpen,
    setExtraOpen,
    registerSummary: (element) => {
      summary.current = element
    },
    submit: () => {
      const built = buildManualTarget(values, presetWorkId)

      setAttempted(true)

      if (built.ok) return built.target

      if (manualExtraHasError(built.errors)) setExtraOpen(true)

      // Shown already (a second failed attempt re-renders nothing): focus it now. Otherwise once it mounts.
      if (summary.current === null) focusSummary.current = true
      else summary.current.focus()

      return undefined
    },
  }
}
