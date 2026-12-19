import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { BlewWordmark } from '@/components/blew-wordmark'
import { MarketingPage } from '@/components/marketing-page'
import { cms } from '@/lib/cms'

const content: Record<string, { title: string; intro: string; body: string[] }> = {
  dashboard: { title: 'Dashboard', intro: 'Your payment activity at a glance.', body: ['Volume                 $24,820', 'Successful payments     184', 'Conversion              72.4%', 'These are prototype analytics.'] },
  'get-started': { title: 'Get started\nwith Blew.', intro: 'A four-step path from zero to your first payment.', body: ['01  Create account', '02  Get API key', '03  Install SDK', '04  Create payment'] },
}

export const dynamicParams = false

export async function generateStaticParams() {
  const pages = await cms.getEntries('pages')
  return [
    ...pages.filter((page) => page.data.status === 'published').map((page) => ({ slug: page.slug })),
    { slug: 'dashboard' },
    { slug: 'get-started' },
  ]
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const entry = await cms.getEntry('pages', slug)
  if (entry?.data.status === 'published') {
    return { title: `${entry.data.title} — Blew`, description: entry.data.description ?? entry.data.subtitle }
  }
  const legacy = content[slug]
  return legacy ? { title: `${legacy.title.replaceAll('\n', ' ')} — Blew`, description: legacy.intro } : {}
}

export default async function RoutePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const entry = await cms.getEntry('pages', slug)
  if (entry?.data.status === 'published') return <MarketingPage page={entry.data} slug={slug} />
  if (!content[slug]) notFound()
  const page = content[slug]
  return <main className="inner-page"><header className="inner-header"><BlewWordmark /><Link href="/" className="back-link"><ArrowLeft /> Back home</Link></header><section className="inner-content"><p className="eyebrow">BLEW / {slug.toUpperCase()}</p><h1>{page.title.split('\n').map((line) => <span key={line}>{line}</span>)}</h1><p className="inner-intro">{page.intro}</p><div className="inner-body">{page.body.map((line) => <p key={line}>{line}</p>)}</div><Link href="/get-started" className="inner-cta">Start building <ArrowUpRight /></Link></section><footer className="inner-footer">© {new Date().getFullYear()} Blew. All rights reserved.</footer></main>
}
