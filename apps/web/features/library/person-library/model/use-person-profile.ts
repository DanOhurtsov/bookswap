'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import type { PersonProfile, PublicUser } from '@bookswap/shared'
import { describeError } from '@/app/lib/api'
import { announceResourceChanged, useReloadOnResourceChange } from '@/app/lib/resource-sync'
import {
  blockPerson,
  fetchPersonProfile,
  removeFriend,
  requestFriendship,
} from '../api/person-requests'
import { isAccessRefusal, profileViewOf, type ProfileAnswer } from './person-profile-view'

export function personProfileKey(id: string) {
  return ['person-profile', id] as const
}

async function readProfile(id: string, signal: AbortSignal): Promise<ProfileAnswer> {
  try {
    return { access: 'granted', profile: await fetchPersonProfile(id, signal) }
  } catch (error) {
    if (isAccessRefusal(error)) return { access: 'refused' }
    throw error
  }
}

/**
 * BS-154: `GET /users/:id/profile` for the person on `/u/<handle>`, as the one `ProfileView` the
 * page draws. Read again whenever a friendship changes anywhere on the page (the header's people
 * search, this page's own actions) and on focus, so the relation and the details never outlive the
 * pair they describe.
 *
 * Privacy, not speed: a refusal replaces the cached profile (`readProfile`); nothing is kept once
 * the page is left (`gcTime: 0`); and nothing read before this page was opened is drawn at all
 * (`isFetchedAfterMount`) — opening the address again reads the pair afresh instead of showing what
 * a former friend could see, however quickly the address is opened again.
 */
export function usePersonProfile(id: string) {
  const client = useQueryClient()
  const query = useQuery({
    queryKey: personProfileKey(id),
    queryFn: ({ signal }) => readProfile(id, signal),
    retry: false,
    gcTime: 0,
  })
  const reload = useCallback(
    () => client.invalidateQueries({ queryKey: personProfileKey(id) }),
    [client, id],
  )

  useReloadOnResourceChange('friends', reload)

  const view = query.isFetchedAfterMount
    ? profileViewOf(query.data, query.error)
    : profileViewOf(undefined, null)

  return { view, reload }
}

export type PersonAction = 'request' | 'remove' | 'block'

export interface PersonConfirmation {
  action: Exclude<PersonAction, 'request'>
  title: string
  description: string
  confirmLabel: string
}

const RUN: Readonly<Record<PersonAction, (userId: string) => Promise<unknown>>> = {
  request: requestFriendship,
  remove: removeFriend,
  block: blockPerson,
}

/**
 * The header's friendship actions: «Додати в друзі» / «Прийняти запит» at once, removing and blocking
 * after a confirmation. One place owns «after a change, announce it»: the profile reads itself again
 * through `usePersonProfile`, the friends lists elsewhere on the page too. The shelf follows the
 * pair: the page draws it per relation, so a new relation reads it anew (`PersonProfile`).
 */
export function usePersonActions(person: PublicUser) {
  const [confirmation, setConfirmation] = useState<PersonConfirmation>()
  const mutation = useMutation({
    mutationFn: (action: PersonAction) => RUN[action](person.id),
    onSuccess: () => {
      announceResourceChanged('friends')
    },
    onSettled: () => {
      setConfirmation(undefined)
    },
  })

  return {
    pending: mutation.isPending,
    failure: mutation.error === null ? undefined : describeError(mutation.error),
    confirmation,
    request: () => {
      mutation.mutate('request')
    },
    confirmRemove: () => {
      setConfirmation({
        action: 'remove',
        title: `Видалити ${person.displayName} з друзів?`,
        description:
          'Активні позичання це не скасує. Ви більше не бачитимете бібліотеку одне одного.',
        confirmLabel: 'Видалити',
      })
    },
    confirmBlock: () => {
      setConfirmation({
        action: 'block',
        title: `Заблокувати ${person.displayName}?`,
        description:
          'Ця людина не зможе надсилати вам запити й бачити вашу бібліотеку. Дружбу буде розірвано.',
        confirmLabel: 'Заблокувати',
      })
    },
    runConfirmed: () => {
      if (confirmation !== undefined) mutation.mutate(confirmation.action)
    },
    dismiss: () => {
      setConfirmation(undefined)
    },
  }
}

export type PersonActions = ReturnType<typeof usePersonActions>

/** The relation the header acts on; `PersonProfile` is the only source of it. */
export type Relation = PersonProfile['relation']
