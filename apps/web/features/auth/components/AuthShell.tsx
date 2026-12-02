import type { ReactNode } from 'react'
import { NavBarLogo } from '@/components/NavBar/NavBarLogo'
import { ThemeToggleButton } from '@/components/ThemeToggle'

/** The brand panel's stack of covers: decoration only, never read out. */
const COVERS = ['Тигролови', 'Інтернат', 'Дюна', 'Felix Austria'] as const

type AuthShellProps = {
  children: ReactNode
}

/**
 * The frame every sign-in screen shares (canvas «Auth Page upd»). The app header is not shown on
 * these routes (`NavBar`), so the shell carries its own way home — the logo — and the theme toggle.
 *
 * Desktop: the brand panel beside the form column. Tablet: the logo above a card. Phone: the logo
 * above the form, no card. One logo link is laid out at a time; the other is `display: none`.
 */
export function AuthShell({ children }: AuthShellProps) {
  return (
    <div className="auth-screen">
      <section className="auth-brand" aria-label="Про BookSwap">
        <div className="auth-brand__logo">
          <NavBarLogo />
        </div>
        <div className="auth-brand__story">
          <div className="auth-brand__covers" aria-hidden="true">
            {COVERS.map((title) => (
              <span key={title} className="auth-brand__cover">
                {title}
              </span>
            ))}
          </div>
          <p className="auth-brand__title">Книжки, якими діляться друзі</p>
          <p className="auth-brand__text">
            Покажіть свою полицю, попросіть почитати в друзів і завжди знайте, де ваші книжки.
          </p>
        </div>
        <p className="auth-brand__copy">© BookSwap</p>
      </section>

      <main className="canvas-theme auth-main">
        <div className="auth-main__bar">
          <div className="auth-main__logo">
            <NavBarLogo />
          </div>
          <div className="auth-main__theme">
            <ThemeToggleButton />
          </div>
        </div>
        <div className="auth-card">{children}</div>
        <p className="auth-main__copy">© BookSwap</p>
      </main>
    </div>
  )
}
