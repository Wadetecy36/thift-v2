import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { cookies } from 'next/headers'
import { Bricolage_Grotesque, Figtree, Fraunces } from 'next/font/google'

import { BrandLoadingScreen } from '@/components/brand/brand-loading-screen'
import { MarketplaceProvider } from '@/components/providers/marketplace-provider'
import { ToastProvider } from '@/components/providers/toast-provider'
import { INTRO_COOKIE } from '@/lib/brand'
import { getTheme } from '@/lib/theme'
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

// The established THRIFTED wordmark is set in Fraunces.
const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  display: 'swap',
})

const title = 'THRIFTED — Good clothes. Fair prices.'
const description =
  'Hand-picked, freshly washed pre-loved clothes at fair prices across Ghana. New drops every Friday. Cash on delivery nationwide, free pick-up in Accra and Kumasi.'

export const metadata: Metadata = {
  title: {
    default: `${title} | Ghanaian thrift marketplace`,
    template: '%s · THRIFTED',
  },
  description,
  applicationName: 'THRIFTED',
  appleWebApp: {
    capable: true,
    title: 'THRIFTED',
    statusBarStyle: 'default',
  },
  keywords: [
    'thrift Ghana',
    'second-hand clothing',
    'pre-loved fashion',
    'Kantamanto',
    'Accra',
    'Kumasi',
    'affordable clothes',
    'cash on delivery',
  ],
  openGraph: {
    title: `${title} | THRIFTED Ghana`,
    description,
    siteName: 'THRIFTED',
    locale: 'en_GH',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${title} | THRIFTED Ghana`,
    description,
  },
}

export async function generateViewport(): Promise<Viewport> {
  const theme = await getTheme()
  return {
    colorScheme: theme === 'dark' ? 'dark' : 'light',
    themeColor: '#0b7d52',
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const [theme, cookieStore] = await Promise.all([getTheme(), cookies()])
  const showIntro = !cookieStore.get(INTRO_COOKIE)

  return (
    <html
      lang="en-GH"
      data-theme={theme}
      suppressHydrationWarning
      className={`${bricolage.variable} ${figtree.variable} ${fraunces.variable} bg-background`}
    >
      <body className="font-sans antialiased">
        <ToastProvider>
          <MarketplaceProvider>
            <BrandLoadingScreen initialVisible={showIntro} />
            {children}
          </MarketplaceProvider>
        </ToastProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
