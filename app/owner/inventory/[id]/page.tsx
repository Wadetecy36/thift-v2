import type { Metadata } from 'next'

import { ProductForm } from '@/components/dashboard/product-form'

export const metadata: Metadata = {
  title: 'Edit listing',
  description: 'Update a THRIFTED listing — price, stock, photos and publishing.',
}

export default async function OwnerEditProductPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  return <ProductForm scope="owner" productId={id} />
}
