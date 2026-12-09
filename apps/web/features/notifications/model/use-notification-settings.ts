'use client'

import { useEffect, useRef, useState } from 'react'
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
  linkTimeLeftMs,
  toMatrix,
  toggleCell,
  type PreferenceMatrix,
} from '@/app/lib/notification-preferences'
import { displayDecision, type DisplayDecision } from '@/app/lib/resource-state'
import { useNotificationPreferences } from '@/app/lib/use-notification-preferences'
import { useToastManager } from '@/components/ui/toast'
import { linkPhase, rebaseChanges, withChanges, type LinkPhase } from './notification-settings-view'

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
  /** The API's own error (`ApiRequestError`, with its constraints) or the described one. */
  error: Error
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
  /** How long the link still works, in ms; `null` with no link or once it has expired. */
  linkLeft: number | null
  linkPhase: LinkPhase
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
}

/**
 * The form's state and its three requests; one at a time, each with its own failure. Success is
 * the app-wide toast (`useOwnToast`).
 *
 * The form lives as long as the account's page: a fresh answer — Telegram linked after «перевірити»
 * or unlinked, a save read back — does not remount it. The answer becomes the new base, and the
 * person's unsaved changes are laid over it (`rebaseChanges`).
 */
export function useNotificationSettingsForm({
  data,
  reload,
}: SettingsFormInput): NotificationSettingsForm {
  const saved = toMatrix(data.preferences, data.channels.telegram.connected)
  const notify = useOwnToast()
  const botLink = useBotLink()

  /** The cells the person changed and has not saved: what they chose, not a whole matrix. */
  const [changes, setChanges] = useState<NotificationPreference[]>([])
  /** The answer `changes` were laid on. */
  const [base, setBase] = useState(data)
  const [busy, setBusy] = useState<SettingsAction>()
  const [failure, setFailure] = useState<SettingsFailure>()
  const [confirmingUnlink, setConfirmingUnlink] = useState(false)

  // A fresh answer is adjusted for DURING render, as `useShownPreferences` above does: React renders
  // again at once without committing, where an effect would first show a frame of the old ticks on
  // the new answer.
  if (data !== base) {
    const telegramChanged = data.channels.telegram.connected !== base.channels.telegram.connected

    setBase(data)
    setChanges(rebaseChanges(changes, saved, { telegramChanged }))

    if (telegramChanged) {
      // Linked: the one-time link has done its job. Kept, it would come back — still ticking — as
      // «Відкрити Telegram» the moment the account is unlinked, offering a token already spent.
      botLink.clear()
      setConfirmingUnlink(false)
    }
  }

  const matrix = withChanges(saved, changes)
  const pending = changedCells(saved, matrix)

  async function run(action: SettingsAction, work: () => Promise<string | undefined>) {
    setFailure(undefined)
    setBusy(action)

    try {
      const done = await work()

      if (done !== undefined) notify(done)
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
      botLink.show(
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
      // The link goes when the fresh answer says «unlinked» (see the adjustment above), not here.
      await reload()

      return 'Telegram відключено.'
    })
  }

  return {
    matrix,
    pending,
    busy,
    failure,
    link: botLink.link,
    linkLeft: botLink.left,
    linkPhase: botLink.phase,
    confirmingUnlink,
    toggle: (type, channel) => {
      setChanges(changedCells(saved, toggleCell(matrix, type, channel)))
    },
    reset: () => {
      setChanges([])
      // The banner spoke of changes that are now gone.
      if (failure?.action === 'save') setFailure(undefined)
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

/**
 * A toast of this page that is said only while the page that asked for it is on screen.
 *
 * The toast is app-wide (`ToastProvider` in the root layout), and a request outlives the page that
 * sent it: a save or an unlink that finishes after a sign-out, or after a sign-in as someone else,
 * would greet whoever is here now with the previous account's «Налаштування збережено.». The form is
 * keyed by the account (`NotificationSettingsScreen`), so another account — or none — means this
 * instance is gone, and with it its right to speak.
 */
function useOwnToast(): (title: string) => void {
  const toasts = useToastManager()
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true

    return () => {
      mounted.current = false
    }
  }, [])

  return (title) => {
    if (mounted.current) toasts.add({ title })
  }
}

/**
 * The one-time bot link of the last «Підключити» and its countdown (§7.4: ten minutes).
 *
 * The clock is set together with the link, in the one place a link appears: a new link never shows
 * the previous one's countdown or its «expired», not even for the second before the first tick, and
 * no caller has to remember to restart anything. Whether the link has expired is derived from
 * `expiresAt` alone, never a state someone else can take away from under it.
 */
function useBotLink() {
  const [link, setLink] = useState<TelegramLinkResponse>()
  const [now, setNow] = useState(0)

  useEffect(() => {
    if (link === undefined) return undefined

    const timer = setInterval(() => {
      const current = Date.now()

      setNow(current)

      // No point ticking on: the link stays expired until a new one replaces it.
      if (linkTimeLeftMs(link.expiresAt, current) === null) clearInterval(timer)
    }, 1000)

    return () => {
      clearInterval(timer)
    }
  }, [link])

  const left = link === undefined ? null : linkTimeLeftMs(link.expiresAt, now)

  return {
    link,
    left,
    phase: linkPhase(link, left),
    show: (next: TelegramLinkResponse) => {
      setNow(Date.now())
      setLink(next)
    },
    clear: () => {
      setLink(undefined)
    },
  }
}
