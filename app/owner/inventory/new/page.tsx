import type { Metadata } from 'next'

import { ProductForm } from '@/components/dashboard/product-form'

export const metadata: Metadata = {
  title: 'Add a piece',
  description: 'Create a new THRIFTED listing with price, stock, condition and photos.',
}

export default function OwnerNewProductPage() {
  return <ProductForm scope="owner" />
}
