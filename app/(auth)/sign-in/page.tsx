import type { Metadata } from 'next'

import { SignInView } from '@/components/auth/sign-in-view'

export const metadata: Metadata = {
  title: 'Sign in',
  description: 'Sign in to your THRIFTED account to see orders, offers and messages.',
}

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>
}) {
  const params = await searchParams
  const next = typeof params.next === 'string' ? params.next : null
  return <SignInView next={next} />
}
