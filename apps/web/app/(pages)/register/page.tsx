import { Suspense } from 'react'
import { AuthShell } from '@/features/auth'
import { RegisterForm } from '@/features/auth/index.client'

export default function RegisterPage() {
  return (
    <AuthShell>
      {/* useSearchParams needs a Suspense boundary, otherwise the page is not prerendered. */}
      <Suspense fallback={null}>
        <RegisterForm />
      </Suspense>
    </AuthShell>
  )
}
