import type { Metadata } from 'next'

import { ProductForm } from '@/components/dashboard/product-form'

export const metadata: Metadata = {
  title: 'Edit product',
  description: 'Edit a THRIFTED product listing from the super admin dashboard.',
}

export default async function AdminEditProductPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  return <ProductForm scope="admin" productId={id} />
}
