'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { ChevronLeftIcon } from 'lucide-react'
import type { NotificationPreferencesResponse } from '@bookswap/shared'
import { useGuestRedirect } from '@/app/lib/use-login-redirect'
import { useSession } from '@/app/lib/use-session'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FormStatus } from '@/components/Form/FormStatus'
import {
  useNotificationSettingsForm,
  useShownPreferences,
} from '../model/use-notification-settings'
import { NotificationSettingsChannels } from './NotificationSettingsChannels'
import { NotificationSettingsEvents } from './NotificationSettingsEvents'

/**
 * `/notifications/settings` (canvas «Notification Settings Page upd», §7.4–7.6): the channels, the
 * matrix «тип події × канал» and linking Telegram. The guard lives here, the settings below it, so
 * nothing reads the preferences before there is a signed-in user.
 */
export function NotificationSettingsScreen() {
  const { state: session } = useSession()

  useGuestRedirect(session.status)

  if (session.status === 'loading') {
    return (
      <Shell>
        <p className="status status--pending">Перевіряю сесію…</p>
      </Shell>
    )
  }

  if (session.status === 'error') {
    return (
      <Shell>
        <FormStatus error={new Error(session.message)} />
      </Shell>
    )
  }

  if (session.status !== 'authenticated') {
    return (
      <Shell>
        <p className="status status--pending">Потрібен вхід. Переадресовую…</p>
      </Shell>
    )
  }

  // Keyed by the account: another sign-in on this tab is another page, so nothing of the previous
  // account — its unsaved ticks, its bot link, its success line — outlives the switch.
  return <SettingsBody key={session.user.id} />
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="page canvas-theme notification-settings-page">
      <div className="nst-column">
        <nav className="nst-trail" aria-label="Навігація">
          <Link className="nst-trail__back" href="/notifications">
            <ChevronLeftIcon aria-hidden="true" />
            Сповіщення
          </Link>
          <span className="nst-trail__here">
            <span aria-hidden="true">/</span>
            <span aria-current="page">Налаштування</span>
          </span>
        </nav>

        <div className="nst-head">
          <h1>Налаштування сповіщень</h1>
          <p>Що й куди надсилати.</p>
        </div>

        {children}
      </div>
    </main>
  )
}

function SettingsBody() {
  const preferences = useShownPreferences()
  const [notice, setNotice] = useState<string>()
  const { data } = preferences

  // No data at all yet: either the very first request, or it failed before anything was shown. Only
  // here is a page without the form justified — everywhere else the form stays on screen.
  if (data === undefined) {
    return (
      <Shell>
        {preferences.loadError === undefined ? (
          <p className="status status--pending">Завантажую налаштування…</p>
        ) : (
          <FormStatus error={new Error(preferences.loadError)} />
        )}
      </Shell>
    )
  }

  return (
    <Shell>
      {/* The data is here (maybe a second old during a background reload): the form stays mounted,
          and a quiet line says a refresh is on its way without taking the form from under the hand. */}
      {preferences.refreshing && <p className="status status--pending">Оновлюю…</p>}

      {/* A background failure (5xx or the network during «Я натиснув Start — перевірити») was once
          not shown at ALL while old data stayed: the person saw the old form and no hint the check
          had failed. A line, not a replacement page: the form and the bot link stay where they are.
          It goes away by itself on the next good reload, with no state or effect of its own. */}
      {preferences.backgroundErrorMessage !== undefined && (
        <FormStatus
          error={new Error(`Не вдалося оновити: ${preferences.backgroundErrorMessage}`)}
        />
      )}

      {/* `key` remounts the form when Telegram's state changes: otherwise the local matrix would
          outlive the link and keep showing the old column. */}
      <SettingsForm
        key={data.channels.telegram.connected ? 'linked' : 'unlinked'}
        data={data}
        reload={preferences.reload}
        refreshing={preferences.refreshing}
        notice={notice}
        onNotice={setNotice}
      />
    </Shell>
  )
}

type SettingsFormProps = {
  data: NotificationPreferencesResponse
  reload: () => Promise<void>
  refreshing: boolean
  notice: string | undefined
  onNotice: (notice: string | undefined) => void
}

function SettingsForm({ data, reload, refreshing, notice, onNotice }: SettingsFormProps) {
  const form = useNotificationSettingsForm({ data, reload, refreshing, onNotice })

  return (
    <>
      <FormStatus error={form.failure?.error} success={notice} />

      <NotificationSettingsChannels channels={data.channels} form={form} />
      <NotificationSettingsEvents channels={data.channels} form={form} />

      <ConfirmDialog
        open={form.confirmingUnlink}
        title="Відключити Telegram?"
        description="Сповіщення перестануть приходити в бота. Налаштування збережуться — після повторного підключення вони повернуться."
        confirmLabel="Відключити"
        pending={form.busy !== undefined}
        onConfirm={form.unlink}
        onCancel={form.dismissUnlink}
      />
    </>
  )
}
