'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, type ReactNode } from 'react'

type AuthHeaderProps = {
  title: string
  lead: string
}

/** The form screens' title and lead line. */
export function AuthHeader({ title, lead }: AuthHeaderProps) {
  return (
    <header className="auth-header">
      <h1>{title}</h1>
      <p>{lead}</p>
    </header>
  )
}

type AuthSubmitProps = {
  pending: boolean
  label: string
  /** Announced while the request runs; the button itself keeps its name. */
  pendingLabel: string
}

/**
 * The full-width primary button. While the request runs it shows a spinner and keeps its name, so
 * nothing on screen jumps; the polite status next to it is what a screen reader hears instead.
 */
export function AuthSubmit({ pending, label, pendingLabel }: AuthSubmitProps) {
  return (
    <>
      <button type="submit" className="auth-button auth-button--primary" disabled={pending}>
        {pending && <AuthSpinner />}
        {label}
      </button>
      <span className="sr-only" role="status">
        {pending ? pendingLabel : ''}
      </span>
    </>
  )
}

export function AuthSpinner() {
  return (
    <svg className="auth-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="2" opacity=".3" />
      <path d="M20 12a8 8 0 0 0-8-8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

type AuthResultTone = 'mail' | 'done' | 'error'

type AuthResultProps = {
  tone: AuthResultTone
  title: string
  text: ReactNode
  children?: ReactNode
}

/**
 * A screen that reports what happened (a letter sent, a password changed, a broken link) instead
 * of a form. It replaces the form under the keyboard, so focus moves to its heading — otherwise it
 * would fall to `<body>` with the removed button — and the heading is described by the text, which
 * a screen reader then reads with it.
 */
export function AuthResult({ tone, title, text, children }: AuthResultProps) {
  const heading = useRef<HTMLHeadingElement>(null)
  const textId = useId()

  useEffect(() => {
    heading.current?.focus()
  }, [])

  return (
    <div className="auth-result">
      <span className={`auth-result__icon auth-result__icon--${tone}`} aria-hidden="true">
        <ResultIcon tone={tone} />
      </span>
      <h1 ref={heading} tabIndex={-1} aria-describedby={textId}>
        {title}
      </h1>
      <p id={textId}>{text}</p>
      {children}
    </div>
  )
}

function ResultIcon({ tone }: { tone: AuthResultTone }) {
  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  } as const

  switch (tone) {
    case 'mail':
      return (
        <svg {...common} strokeWidth="1.8">
          <path d="M4 6.5h16v11H4z" />
          <path d="m4 7 8 6 8-6" />
        </svg>
      )
    case 'done':
      return (
        <svg {...common} strokeWidth="2.2">
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
      )
    case 'error':
      return (
        <svg {...common} strokeWidth="2">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7.5v5.5M12 16.5h.01" />
        </svg>
      )
  }
}

/** «Повернутися до входу» under the recovery screens. */
export function BackToLogin() {
  return (
    <Link href="/login" className="auth-link auth-link--back">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M15 5l-7 7 7 7" />
      </svg>
      Повернутися до входу
    </Link>
  )
}
