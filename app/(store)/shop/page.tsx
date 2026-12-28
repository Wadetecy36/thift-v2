import type { Metadata } from 'next'

import { ShopView } from '@/components/store/shop-view'

export const metadata: Metadata = {
  title: 'Shop all pieces',
  description:
    'Browse every pre-loved piece at THRIFTED — filter by category, size, condition and price. One of each piece, cash on delivery across Ghana.',
}

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; category?: string | string[] }>
}) {
  const params = await searchParams
  const q = typeof params.q === 'string' ? params.q : ''
  const category = typeof params.category === 'string' ? params.category : 'all'

  return <ShopView key={`${q}|${category}`} initialQuery={q} initialCategory={category} />
}
