import type { Metadata } from 'next'

import { ProductView } from '@/components/store/product-view'
import { SEED_PRODUCTS } from '@/lib/demo/seed'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  const product = SEED_PRODUCTS.find((item) => item.id === id)
  if (!product) {
    // New demo listings live in the browser, so the server only knows their id.
    return {
      title: 'Piece details',
      description:
        'View a pre-loved piece at THRIFTED — condition, size, price in GH₵ and cash on delivery across Ghana.',
    }
  }
  return {
    title: product.name,
    description: `${product.brand} · ${product.condition} · size ${product.size}. ${product.description.slice(0, 120)}`.slice(
      0,
      158,
    ),
  }
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <ProductView id={id} />
}
