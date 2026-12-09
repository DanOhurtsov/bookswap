'use client'

import { useState } from 'react'
import {
  telegramLinkResponseSchema,
  type NotificationPreference,
  type NotificationPreferencesResponse,
  type NotificationType,
  type PreferenceChannel,
  type TelegramLinkResponse,
} from '@bookswap/shared'
import { ApiRequestError, apiRequest, describeError } from '@/app/lib/api'
import {
  changedCells,
  toMatrix,
  toggleCell,
  type PreferenceMatrix,
} from '@/app/lib/notification-preferences'
import { displayDecision, type DisplayDecision } from '@/app/lib/resource-state'
import { useNotificationPreferences } from '@/app/lib/use-notification-preferences'

export interface ShownPreferences extends DisplayDecision<NotificationPreferencesResponse> {
  /** The first read failed: there is no form yet to keep on screen. */
  loadError: string | undefined
  reload: () => Promise<void>
}

/**
 * The preferences as the page shows them: the last loaded answer stays while a newer one is on its way.
 *
 * `useApiResource` deliberately reports `status: 'loading'` for EVERY new generation of the request,
 * the background `reload()` included (after «Я натиснув Start — перевірити», say), not just the first.
 * The old page rendered the full-screen «Завантажую…» instead of the form on each such reload: the
 * form — and the bot link with it — was unmounted and lost even while `connected` stayed `false`.
 * The first load (no data yet) and a background refresh (data shown, a fresher copy on its way) are
 * different states for a person and must not look the same.
 */
export function useShownPreferences(): ShownPreferences {
  const { state, reload } = useNotificationPreferences()
  const [lastData, setLastData] = useState<NotificationPreferencesResponse>()

  // Adjusting state DURING render — the documented React pattern «inputs changed, update the derived
  // value» that `use-resource.ts` already uses for `tracked`: React re-renders at once without
  // committing, where `useEffect` would add a frame with the old data on screen.
  if (state.status === 'ready' && state.data !== lastData) setLastData(state.data)

  // Which combination of status and last data gives the form, the refresh line or the background
  // error is decided by one tested pure function (`resource-state.spec.ts`), not by branches here.
  const decision = displayDecision(state, lastData)

  return {
    ...decision,
    loadError: decision.data === undefined && state.status === 'error' ? state.message : undefined,
    reload,
  }
}

/** One request at a time: a save, a new bot link or unlinking Telegram. */
export type SettingsAction = 'save' | 'connect' | 'unlink'

export interface SettingsFailure {
  action: SettingsAction
  error: unknown
}

export interface NotificationSettingsForm {
  /** What the person sees ticked: the saved matrix plus their unsaved changes. */
  matrix: PreferenceMatrix
  /** The changed cells — exactly what «Зберегти» sends. */
  pending: NotificationPreference[]
  busy: SettingsAction | undefined
  failure: SettingsFailure | undefined
  /** The one-time bot link of the last «Підключити», until the account is linked. */
  link: TelegramLinkResponse | undefined
  /** A background read of the preferences is under way (after a save or «перевірити»). */
  refreshing: boolean
  confirmingUnlink: boolean
  toggle: (type: NotificationType, channel: PreferenceChannel) => void
  reset: () => void
  save: () => void
  connect: () => void
  /** «Я натиснув Start — перевірити»: read the preferences again to see whether the bot linked. */
  checkLink: () => void
  askUnlink: () => void
  dismissUnlink: () => void
  unlink: () => void
}

interface SettingsFormInput {
  data: NotificationPreferencesResponse
  reload: () => Promise<void>
  refreshing: boolean
  /**
   * The success line is owned above the form: a save or an unlink ends in `reload()`, which may
   * remount the form (Telegram's state changed — its `key` did). A line kept inside would vanish
   * with it: the person pressed «Відключити», saw the button go and got no word that it worked.
   */
  onNotice: (notice: string | undefined) => void
}

/** The form's state and its three requests; one at a time, each with its own failure. */
export function useNotificationSettingsForm({
  data,
  reload,
  refreshing,
  onNotice,
}: SettingsFormInput): NotificationSettingsForm {
  const saved = toMatrix(data.preferences, data.channels.telegram.connected)

  const [matrix, setMatrix] = useState<PreferenceMatrix>(saved)
  const [busy, setBusy] = useState<SettingsAction>()
  const [failure, setFailure] = useState<SettingsFailure>()
  const [link, setLink] = useState<TelegramLinkResponse>()
  const [confirmingUnlink, setConfirmingUnlink] = useState(false)

  const pending = changedCells(saved, matrix)

  async function run(action: SettingsAction, work: () => Promise<string | undefined>) {
    setFailure(undefined)
    onNotice(undefined)
    setBusy(action)

    try {
      onNotice(await work())
    } catch (error) {
      setFailure({
        action,
        error: error instanceof ApiRequestError ? error : new Error(describeError(error)),
      })
    } finally {
      setBusy(undefined)
    }
  }

  function save(): void {
    void run('save', async () => {
      // The API rejects an empty list (400), and rightly: it means nothing. The button is disabled
      // then; this is only a safety net.
      if (pending.length === 0) return 'Змін немає.'

      await apiRequest('/me/notification-preferences', {
        method: 'PUT',
        body: { preferences: pending },
      })
      await reload()

      return 'Налаштування збережено.'
    })
  }

  function connect(): void {
    void run('connect', async () => {
      setLink(
        await apiRequest('/me/telegram/link', {
          method: 'POST',
          schema: telegramLinkResponseSchema,
        }),
      )

      return undefined
    })
  }

  function unlink(): void {
    setConfirmingUnlink(false)

    void run('unlink', async () => {
      await apiRequest('/me/telegram', { method: 'DELETE' })
      setLink(undefined)
      await reload()

      return 'Telegram відключено.'
    })
  }

  return {
    matrix,
    pending,
    busy,
    failure,
    link,
    refreshing,
    confirmingUnlink,
    toggle: (type, channel) => {
      setMatrix(toggleCell(matrix, type, channel))
    },
    reset: () => {
      setMatrix(saved)
    },
    save,
    connect,
    checkLink: () => {
      void reload()
    },
    askUnlink: () => {
      setConfirmingUnlink(true)
    },
    dismissUnlink: () => {
      setConfirmingUnlink(false)
    },
    unlink,
  }
}
