import type { Metadata } from 'next'

import { ProductForm } from '@/components/dashboard/product-form'

export const metadata: Metadata = {
  title: 'Create product',
  description: 'Create a new THRIFTED product listing from the super admin dashboard.',
}

export default function AdminNewProductPage() {
  return <ProductForm scope="admin" />
}
