'use client'

import { useState, type InputHTMLAttributes } from 'react'
import { FieldShell } from '@/components/Form/FormFields'

type PasswordFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'type'> & {
  id: string
  label: string
  error?: string
  hint?: string
}

/**
 * A password input with a show/hide toggle. Only the input's `type` changes: the same element
 * stays mounted, so the value, the caret and the browser's autofill survive, and focus stays on
 * the toggle. The toggle's name says what it will do next, and `aria-controls` ties it to the input.
 */
export function PasswordField({ id, label, error, hint, ...input }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false)

  return (
    <FieldShell id={id} label={label} error={error} hint={hint}>
      {({ describedBy, invalid }) => (
        <div className="auth-password">
          <input
            {...input}
            id={id}
            type={visible ? 'text' : 'password'}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
          <button
            type="button"
            className="auth-password__toggle"
            aria-label={visible ? 'Сховати пароль' : 'Показати пароль'}
            aria-controls={id}
            onClick={() => {
              setVisible(!visible)
            }}
          >
            {visible ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        </div>
      )}
    </FieldShell>
  )
}

const ICON = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: '1.75',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const

function EyeIcon() {
  return (
    <svg {...ICON}>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

function EyeOffIcon() {
  return (
    <svg {...ICON}>
      <path d="M3 3l18 18M10.6 5.6A9.7 9.7 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.7M6.6 6.6A17 17 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.4-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </svg>
  )
}
