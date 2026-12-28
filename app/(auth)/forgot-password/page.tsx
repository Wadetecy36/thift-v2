import type { Metadata } from 'next'

import { ForgotPasswordView } from '@/components/auth/forgot-password-view'

export const metadata: Metadata = {
  title: 'Reset password',
  description: 'Request a password reset link for your THRIFTED account.',
}

export default function ForgotPasswordPage() {
  return <ForgotPasswordView />
}
