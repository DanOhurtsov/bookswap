'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Why the form asks before it is left: «Скасувати» (or `Esc`), a link followed elsewhere — the
 * header, a book, a friend — or the browser's own «Назад» (canvas «Редагування — вихід без
 * збереження»; plan BS-148 H). They differ in wording and in where «yes» leads.
 */
export type LeaveQuestion = { kind: 'cancel' } | { kind: 'leave'; href: string } | { kind: 'back' }

export interface UnsavedChanges {
  /** The question on screen, `null` while there is none. */
  question: LeaveQuestion | null
  /** A question is on screen. */
  confirming: boolean
  /** «Скасувати» and `Esc`: leave at once when nothing changed, otherwise ask first. */
  cancel: () => void
  /** «Продовжити редагування». */
  keepEditing: () => void
  /** «Скасувати зміни» / «Вийти без збереження»: the draft is dropped and the form is left. */
  discard: () => void
  /** Back to the profile, for whoever closes the form — a save included: no history entry of the
   * form's own is left behind. */
  leave: () => void
}

/** Marks the history entry the form adds over its own while there is something to lose. */
const GUARD = 'bookswapUnsavedGuard'

function isGuard(state: unknown): boolean {
  return typeof state === 'object' && state !== null && GUARD in state
}

/** The address a click would open in this tab of this app, or `null` when the form need not ask. */
function inAppTarget(event: MouseEvent): string | null {
  if (event.defaultPrevented || event.button !== 0) return null
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null

  const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null

  if (!(anchor instanceof HTMLAnchorElement)) return null
  if ((anchor.target !== '' && anchor.target !== '_self') || anchor.hasAttribute('download')) {
    return null
  }

  const url = new URL(anchor.href)
  const here = window.location

  if (url.origin !== here.origin) return null
  // Only the fragment differs: the page stays, and so does the form.
  if (url.pathname === here.pathname && url.search === here.search) return null

  return `${url.pathname}${url.search}${url.hash}`
}

/**
 * BS-148: leaving the edit form never loses typing by accident. `Esc` is «Скасувати» (and, while the
 * question is open, «Продовжити редагування»); a link to another page of the app and the browser's
 * «Назад» ask «Вийти без збереження?» first; closing or reloading the tab with changes gets the
 * browser's own warning. While a save is in flight (`locked`) nothing here leaves: the answer decides
 * — a link followed or «Назад» then goes as before, and the save's own callbacks are dropped with the
 * form.
 *
 * «Назад» cannot be cancelled, so it is given something to take: while there are changes, a second
 * entry with the same address (the guard) stands over the form's own. «Назад» takes the guard, Next
 * restores the very same page and the form stays as it is; the guard goes back on and the question
 * is asked. Every way out first takes the guard back, so the history holds what it would without it.
 */
export function useUnsavedChanges({
  dirty,
  locked,
  leave,
  go,
}: {
  dirty: boolean
  locked: boolean
  /** Back to the profile: «Скасувати» without changes, «Скасувати зміни». */
  leave: () => void
  /** To the page a link pointed at, once the person agreed to drop the draft. */
  go: (href: string) => void
}): UnsavedChanges {
  const [question, setQuestion] = useState<LeaveQuestion | null>(null)

  // History bookkeeping; the listeners below are added once and read these.
  /** The guard is the current history entry. */
  const onGuard = useRef(false)
  /** The address the guard stands on — the form's own. */
  const guardHref = useRef<string | null>(null)
  /** There is an entry before the form's own, so «Назад» has somewhere to go. */
  const canGoBack = useRef(true)
  /** What to do once the guard has been taken back. */
  const afterUnguard = useRef<(() => void) | null>(null)
  /** The form is on its way out: nothing is guarded or asked any more. */
  const released = useRef(false)

  /** Takes the guard back first, so the form's way out leaves no entry of its own behind. */
  const exit = (navigate: () => void) => {
    released.current = true
    if (!onGuard.current) {
      navigate()
      return
    }
    afterUnguard.current = navigate
    window.history.back()
  }

  const controller: UnsavedChanges = {
    question,
    confirming: question !== null,
    cancel: () => {
      if (locked) return
      if (dirty) setQuestion({ kind: 'cancel' })
      else exit(leave)
    },
    keepEditing: () => {
      setQuestion(null)
    },
    discard: () => {
      if (locked || question === null) return
      setQuestion(null)
      if (question.kind === 'leave') {
        const { href } = question

        exit(() => {
          go(href)
        })
      } else if (question.kind === 'cancel') {
        exit(leave)
      } else if (canGoBack.current) {
        // Over the guard and the form's own entry, to the page «Назад» was pressed for.
        released.current = true
        window.history.go(-2)
      } else {
        // The form opened the tab: there is no page before it, the profile is the nearest one.
        exit(leave)
      }
    },
    leave: () => {
      exit(leave)
    },
  }

  // The listeners are added once; they read the latest state through the refs.
  const latest = useRef(controller)
  const guarded = useRef(false)

  useEffect(() => {
    latest.current = controller
    guarded.current = dirty && !locked
  })

  // With changes the guard goes on, once: a guard already there (a reload, «Вперед») is reused.
  useEffect(() => {
    if (!dirty || locked || released.current || onGuard.current) return

    window.history.pushState({ [GUARD]: true }, '')
    onGuard.current = true
    guardHref.current = window.location.href
    // `pushState` drops every entry after the new one, so the length is its position plus one.
    canGoBack.current = window.history.length > 2
  })

  useEffect(() => {
    if (isGuard(window.history.state)) {
      onGuard.current = true
      guardHref.current = window.location.href
    }

    function onKeyDown(event: KeyboardEvent): void {
      // A popup that closes on Escape (a select, a dialog) has already used it.
      if (event.key !== 'Escape' || event.defaultPrevented) return

      if (latest.current.question !== null) latest.current.keepEditing()
      else latest.current.cancel()
    }

    // Capture, on the document: it runs before React's own listener, so a `next/link` never sees a
    // click the form has stopped.
    function onClick(event: MouseEvent): void {
      if (!guarded.current || released.current) return

      const href = inAppTarget(event)

      if (href === null) return
      event.preventDefault()
      event.stopPropagation()
      setQuestion({ kind: 'leave', href })
    }

    // Runs after Next's own listener, which has already restored the entry's page.
    function onPopState(event: PopStateEvent): void {
      const fromGuard = onGuard.current

      onGuard.current = isGuard(event.state)

      const next = afterUnguard.current

      if (next !== null) {
        afterUnguard.current = null
        next()
        return
      }
      if (released.current) return
      if (onGuard.current) {
        // «Вперед» onto the guard again: «Назад» is no longer being asked about.
        setQuestion((open) => (open?.kind === 'back' ? null : open))
        return
      }
      // Only one step from the guard onto the form's own entry; any longer jump is not stopped.
      if (!fromGuard || window.location.href !== guardHref.current) return

      if (guarded.current) {
        window.history.pushState({ [GUARD]: true }, '')
        onGuard.current = true
        setQuestion({ kind: 'back' })
      } else if (canGoBack.current) {
        // Nothing to lose (or a save in flight, like a link): this «Назад» goes where it was meant to.
        released.current = true
        window.history.back()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('click', onClick, true)
    window.addEventListener('popstate', onPopState)

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('click', onClick, true)
      window.removeEventListener('popstate', onPopState)
    }
  }, [])

  useEffect(() => {
    if (!dirty) return

    function onBeforeUnload(event: BeforeUnloadEvent): void {
      // «Вийти без збереження» was the answer: a page before the form in another document must not ask again.
      if (released.current) return
      event.preventDefault()
    }

    window.addEventListener('beforeunload', onBeforeUnload)

    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
    }
  }, [dirty])

  return controller
}
