'use client'

import type { Edition } from '@bookswap/shared'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { manualFormHref } from './search-address-urls'

/**
 * Which edition's form should take focus when it mounts. Kept by the screen above «Уточнити дані»'s form:
 * the form is keyed by its edition, so a choice that reaches the address remounts it, and only the screen
 * survives to say the new form came from a choice.
 */
export type EditionArrival = {
  /** A choice of `editionId` is on its way into the address. */
  expect: (editionId: string) => void
  /** Whether `editionId`'s form arrived by a choice; true once, then forgotten. */
  take: (editionId: string) => boolean
}

function createEditionArrival(): EditionArrival {
  let expected: string | undefined

  return {
    expect: (editionId) => {
      expected = editionId
    },
    take: (editionId) => {
      if (expected !== editionId) return false
      expected = undefined

      return true
    },
  }
}

/** The screen's one `EditionArrival`, stable across renders and across its form's remounts. */
export function useEditionArrival(): EditionArrival {
  const [arrival] = useState(createEditionArrival)

  return arrival
}

export type EditionSwitch = {
  /** The edition shown chosen: the address's, or the one chosen and not in the address yet. */
  chosenId: string
  /**
   * A choice is on its way into the address. Until it lands the form still belongs to the edition the
   * address names, so nothing may add (it would add THAT edition), correct, leave or choose again.
   */
  switching: boolean
  /** The chosen edition's radio: focused when this form mounted because of a choice. */
  chosenRadio: RefObject<HTMLInputElement | null>
  choose: (candidate: Pick<Edition, 'id' | 'workId'>) => void
}

/**
 * «Яке у вас видання?» of the form for `editionId`. The chosen edition lives in the address, like the one
 * the search opened, so a choice is a `replace` that remounts the form for the new edition: this form
 * never adds anything but its own `editionId`, and the choice, the address and the add target agree once
 * the address moves. Meanwhile `switching` holds every action, and the new form puts focus back on the
 * radio the person chose — the old one is gone with its form.
 */
export function useEditionSwitch(editionId: string, arrival: EditionArrival): EditionSwitch {
  const router = useRouter()
  const parameters = useSearchParams()
  const [target, setTarget] = useState<string>()
  const chosenRadio = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (arrival.take(editionId)) chosenRadio.current?.focus()
  }, [arrival, editionId])

  return {
    chosenId: target ?? editionId,
    switching: target !== undefined,
    chosenRadio,
    choose: (candidate) => {
      if (target !== undefined || candidate.id === editionId) return

      setTarget(candidate.id)
      arrival.expect(candidate.id)
      router.replace(
        manualFormHref(
          new URLSearchParams({ editionId: candidate.id, workId: candidate.workId }),
          parameters,
        ),
        { scroll: false },
      )
    },
  }
}
