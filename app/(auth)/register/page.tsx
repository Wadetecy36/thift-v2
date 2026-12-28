import type { Metadata } from 'next'

import { RegisterView } from '@/components/auth/register-view'

export const metadata: Metadata = {
  title: 'Create account',
  description: 'Create a THRIFTED account to save pieces, make offers and track orders.',
}

export default function RegisterPage() {
  return <RegisterView />
}
