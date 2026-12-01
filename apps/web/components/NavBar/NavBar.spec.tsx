/** @jest-environment jsdom */

import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import { NavBar } from './NavBar'

let mockPathname = '/'

jest.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
}))

jest.mock('@/app/lib/use-session', () => ({
  useSession: () => ({ state: { status: 'guest' } }),
}))

jest.mock('@/components/NavBar/NavBarContent', () => ({
  NavContent: () => <span>header content</span>,
}))

/** Canvas «Auth Page upd»: the sign-in screens draw their own frame, every other page keeps the header. */
it.each(['/login', '/register', '/verify-email', '/forgot-password', '/reset-password', '/login/'])(
  'is not rendered on %s',
  (pathname) => {
    mockPathname = pathname

    render(<NavBar />)

    expect(screen.queryByLabelText('Основні дії')).not.toBeInTheDocument()
  },
)

it.each(['/', '/invite', '/library', '/login-help', '/u/login'])(
  'is rendered on %s',
  (pathname) => {
    mockPathname = pathname

    render(<NavBar />)

    expect(screen.getByLabelText('Основні дії')).toHaveTextContent('header content')
  },
)
