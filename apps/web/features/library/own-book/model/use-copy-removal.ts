'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { describeError } from '@/app/lib/api'
import { useToastManager } from '@/components/ui/toast'
import { invalidateActivation } from '@/features/library/activation/index.client'
import { archiveOwnCopy, deleteOwnCopy } from '../api/own-book-requests'

export type Removal = 'archive' | 'delete'

/** Where each removal leads: the archive shelf, where the copy can be restored, or the library. */
const AFTER: Readonly<Record<Removal, { href: string; toast: string }>> = {
  archive: { href: '/library?view=archive', toast: 'Книжку перенесено в архів' },
  delete: { href: '/library', toast: 'Книжку видалено' },
}

export interface CopyRemoval {
  /** The removal the confirmation dialog is asking about. */
  asking: Removal | undefined
  pending: boolean
  /** A refusal (an active loan, a loan history) or a network failure, as a sentence. */
  failure: string | undefined
  ask: (removal: Removal) => void
  cancel: () => void
  confirm: () => void
}

/**
 * Archive and delete from the copy's own page. Each is the request, then the activation checklist
 * hears that the shelf changed, then the page this copy no longer belongs on is left — this hook owns
 * that order, so a caller cannot forget a step.
 */
export function useCopyRemoval(entryId: string): CopyRemoval {
  const queryClient = useQueryClient()
  const router = useRouter()
  const toasts = useToastManager()
  const [asking, setAsking] = useState<Removal>()

  const mutation = useMutation({
    mutationFn: async (removal: Removal): Promise<void> => {
      if (removal === 'archive') await archiveOwnCopy(entryId)
      else await deleteOwnCopy(entryId)
    },
    onSuccess: async (_answer, removal) => {
      // Stage 8h-2: a copy fewer, or an archived one, changes what the checklist counts.
      await invalidateActivation(queryClient)
      setAsking(undefined)
      toasts.add({ title: AFTER[removal].toast })
      // The copy's own entry is left as it is: refetched now, a deleted copy would flash "not found"
      // on the way out. Coming back to it later asks again, and a 404 then wins (`useOwnBook`).
      router.push(AFTER[removal].href)
    },
    onError: () => {
      setAsking(undefined)
    },
  })

  return {
    asking,
    pending: mutation.isPending,
    failure: mutation.error === null ? undefined : describeError(mutation.error),
    ask: (removal) => {
      mutation.reset()
      setAsking(removal)
    },
    cancel: () => {
      setAsking(undefined)
    },
    confirm: () => {
      if (asking !== undefined) mutation.mutate(asking)
    },
  }
}
