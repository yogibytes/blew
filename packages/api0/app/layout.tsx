import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Open_Sans, Space_Grotesk, Lato, Montserrat, Raleway, Source_Sans_3, Nunito, Playfair_Display, Merriweather, Oswald, Quicksand } from 'next/font/google'
import './globals.css'
import './inner-pages.css'

const quicksand = Quicksand({ subsets: ['latin'], variable: '--font-quicksand', weight: ['400', '500', '600', '700'] })

export const metadata: Metadata = {
  title: 'Blew — Crypto Payments Without the Friction',
  description: 'Accept SOL and USDC payments with developer-first payment infrastructure.',
  generator: 'v0.app',
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: 'white' },
    { media: '(prefers-color-scheme: dark)', color: 'black' },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={quicksand.variable}>
      <body className="antialiased">
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
