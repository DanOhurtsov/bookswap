'use client'

import { CircleAlertIcon } from 'lucide-react'
import { ApiRequestError } from '@/app/lib/api'

type AlertProps = {
  /** What failed, when the message alone would not say it. */
  title?: string
  error: Error
}

/**
 * The canvas error banner. The page says a failure where it happened — the save under the matrix,
 * Telegram in its row — not at the top of a long page the person has scrolled away from.
 *
 * `role="alert"` as in `FormStatus`: focus stays on the button that was pressed, and without it a
 * screen reader would say nothing. The API's constraints are listed as `FormStatus` lists them.
 */
export function NotificationSettingsAlert({ title, error }: AlertProps) {
  const constraints = error instanceof ApiRequestError ? error.constraints : []

  return (
    <div className="nst-alert" role="alert">
      <CircleAlertIcon aria-hidden="true" />
      <div className="nst-alert__text">
        {title !== undefined && <p className="nst-alert__title">{title}</p>}
        <p>{error.message}</p>
        {constraints.length > 0 && (
          <ul>
            {constraints.map((constraint) => (
              <li key={constraint}>{constraint}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
