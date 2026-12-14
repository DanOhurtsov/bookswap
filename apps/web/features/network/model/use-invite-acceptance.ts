'use client'

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query'
import { useState } from 'react'
import type { AcceptInvitationResponse, ResolveInvitationResponse } from '@bookswap/shared'
import { announceResourceChanged } from '@/app/lib/resource-sync'
import { acceptInvitation, resolveInvitation } from '../api/network-requests'
import { toInviteView, type AcceptFacts, type InviteView, type ResolveFacts } from './invite-view'

/**
 * One invitation as one viewer sees it (CONVENTIONS §3.9). The viewer is part of the key, so another
 * account in the same tab never reads this entry, even before `Providers` clears the cache.
 */
const inviteQueryKey = (viewerId: string, token: string) =>
  ['invitation', 'resolve', viewerId, token] as const

const acceptKeyOf = (viewerId: string) => ['invitation', 'accept', viewerId] as const

export interface InviteAcceptanceController {
  view: InviteView
  /** «Прийняти дружбу»: one request, sent only by this click; a click while it runs sends nothing. */
  accept: () => void
  /** «Не зараз»: nothing is sent. */
  decline: () => void
  /**
   * After a failed check, and after an accept whose fate is not known: either way the invitation is
   * asked again first, and accept is never repeated by itself — the friendship may exist already,
   * and only another click on «Прийняти дружбу» sends it again.
   */
  retry: () => void
}

/** Mount it below the session guard, keyed by the viewer. */
export function useInviteAcceptance(viewerId: string, token: string): InviteAcceptanceController {
  const queryClient = useQueryClient()
  const [isDeclined, setDeclined] = useState(false)

  const resolve = useQuery({
    queryKey: inviteQueryKey(viewerId, token),
    queryFn: () => resolveInvitation(token),
    // A failure is shown at once; repeating it silently only delays that.
    retry: false,
    // Asked once per opening of the page: nothing asks again behind the person's back.
    staleTime: Infinity,
    // The token is part of the key: the entry goes as soon as the page does.
    gcTime: 0,
    // Offline, the request is still made and fails: a paused query would look like checking forever.
    networkMode: 'always',
  })

  const mutation = useMutation({
    mutationKey: acceptKeyOf(viewerId),
    mutationFn: () => acceptInvitation(token),
    onSuccess: ({ relation }) => {
      if (relation === 'FRIENDS') announceResourceChanged('friends')
    },
    retry: false,
    // Never parked until the connection returns: a friendship is not created later, unseen.
    networkMode: 'always',
  })

  function accept(): void {
    // Checked in the cache, synchronously: a second click before the re-render finds the first one.
    const inFlight = queryClient
      .getMutationCache()
      .findAll({ mutationKey: acceptKeyOf(viewerId), status: 'pending' })

    if (inFlight.length > 0) return

    mutation.mutate()
  }

  return {
    view: toInviteView({
      resolve: resolveFactsOf(resolve),
      accept: acceptFactsOf(mutation),
      isDeclined,
    }),
    accept,
    decline: () => {
      setDeclined(true)
    },
    retry: () => {
      // Refetch first: the check is drawn at once, and the failed card does not give way to the old offer.
      void resolve.refetch()
      mutation.reset()
    },
  }
}

// Fetching wins over an earlier answer: asking again draws the check, not the old card.
function resolveFactsOf(query: UseQueryResult<ResolveInvitationResponse>): ResolveFacts {
  if (query.isFetching) return { status: 'checking' }
  if (query.isError) return { status: 'failed', error: query.error }
  if (query.data === undefined) return { status: 'checking' }

  return { status: 'ready', resolved: query.data }
}

function acceptFactsOf(
  mutation: UseMutationResult<AcceptInvitationResponse, Error, void>,
): AcceptFacts {
  if (mutation.isPending) return { status: 'accepting' }
  if (mutation.isSuccess) return { status: 'accepted', answer: mutation.data }
  if (mutation.isError) return { status: 'failed', error: mutation.error }

  return { status: 'idle' }
}
