import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Bricolage_Grotesque, Figtree } from 'next/font/google'
import './globals.css'

const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  variable: '--font-bricolage',
  display: 'swap',
})

const figtree = Figtree({
  subsets: ['latin'],
  variable: '--font-figtree',
  display: 'swap',
})

const title = 'THRIFTED — Affordable second-hand clothing in Ghana'
const description =
  'Hand-picked, freshly washed pre-loved clothes at fair prices. New drops every Friday. Pay with MoMo, pick up in Accra and Kumasi, or get nationwide delivery.'

export const metadata: Metadata = {
  title,
  description,
  applicationName: 'THRIFTED',
  keywords: [
    'thrift Ghana',
    'second-hand clothing',
    'pre-loved fashion',
    'Kantamanto',
    'Accra',
    'Kumasi',
    'affordable clothes',
  ],
  openGraph: {
    title,
    description,
    siteName: 'THRIFTED',
    locale: 'en_GH',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
  },
}

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#fbf6ea',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en-GH" className={`${bricolage.variable} ${figtree.variable} bg-background`}>
      <body className="font-sans antialiased">
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
