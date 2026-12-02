import { Suspense } from 'react'
import { AuthShell } from '@/features/auth'
import { ResetPasswordForm } from '@/features/auth/index.client'

export default function ResetPasswordPage() {
  return (
    <AuthShell>
      {/* useSearchParams needs a Suspense boundary, otherwise the page is not prerendered. */}
      <Suspense fallback={<p className="status status--pending">Читаю посилання…</p>}>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  )
}
