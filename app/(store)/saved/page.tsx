import type { Metadata } from 'next'

import { SavedView } from '@/components/store/saved-view'

export const metadata: Metadata = {
  title: 'Saved pieces',
  description: 'The pre-loved pieces you have saved at THRIFTED.',
}

export default function SavedPage() {
  return <SavedView />
}
