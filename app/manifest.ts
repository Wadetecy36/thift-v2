import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'THRIFTED — Ghanaian thrift marketplace',
    short_name: 'THRIFTED',
    description:
      'Hand-picked, freshly washed pre-loved clothes at fair prices across Ghana. New drops every Friday.',
    start_url: '/',
    display: 'standalone',
    background_color: '#fbf6ea',
    theme_color: '#0b7d52',
    icons: [
      { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
      {
        src: '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  }
}
