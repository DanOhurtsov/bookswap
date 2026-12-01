import { Suspense } from 'react'
import { AuthShell } from '@/features/auth'
import { LoginForm } from '@/features/auth/index.client'

export default function LoginPage() {
  return (
    <AuthShell>
      {/* useSearchParams needs a Suspense boundary, otherwise the page is not prerendered. */}
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  )
}
