import { AuthShell } from '@/features/auth'
import { ForgotPasswordForm } from '@/features/auth/index.client'

export default function ForgotPasswordPage() {
  return (
    <AuthShell>
      <ForgotPasswordForm />
    </AuthShell>
  )
}
