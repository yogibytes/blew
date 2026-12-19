import Link from 'next/link'
import { Content } from 'v0-cms/react'
import type { MarketingPageData, MarketingSectionData } from '@/v0-cms.config'
import { SiteHeader } from '@/components/site-header'
import { SiteFooter } from '@/components/site-footer'
import { DocsSidebar } from '@/components/docs-sidebar'
import { CodeBlock } from '@/components/code-block'
import { DocsToc } from '@/components/docs-toc'
import { SecurityVisuals } from '@/components/security-visuals'
import { SolanaMark } from '@/components/solana-mark'
import { BadgeCheck, Blocks, CircleDollarSign, Code2, Coins, FlaskConical, KeyRound, LayoutDashboard, Layers3, Network, PanelsTopLeft, Radio, ReceiptText, Rocket, Server, ShieldCheck, UserRound, Wallet, Zap } from 'lucide-react'

function anchorFor(value: string) {
  return value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-')
}

const solanaFeatures = [
  { title: 'Fast finality', Icon: Zap },
  { title: 'Low network fees', Icon: CircleDollarSign },
  { title: 'USDC and SOL support', Icon: Coins },
]

function iconForCard(title: string) {
  const value = title.toLowerCase()
  if (value.includes('finality')) return Zap
  if (value.includes('network fee')) return CircleDollarSign
  if (value.includes('usdc') || value.includes('sol support')) return Coins
  if (value.includes('checkout')) return PanelsTopLeft
  if (value.includes('payments api')) return Code2
  if (value.includes('webhook')) return Radio
  if (value.includes('dashboard')) return LayoutDashboard
  if (value.includes('funds')) return Wallet
  if (value.includes('chain') || value.includes('verify')) return ShieldCheck
  if (value.includes('least privilege')) return KeyRound
  if (value.includes('server')) return Server
  if (value.includes('customer')) return UserRound
  if (value.includes('test')) return FlaskConical
  if (value.includes('live')) return Rocket
  if (value.includes('invoic')) return ReceiptText
  if (value.includes('marketplace') || value.includes('subscription')) return Network
  if (value.includes('small surface')) return Layers3
  if (value.includes('honest')) return BadgeCheck
  if (value.includes('blew')) return Blocks
  return null
}

function InternalAction({ href, children, secondary = false }: { href: string; children: React.ReactNode; secondary?: boolean }) {
  const safeHref = (href.startsWith('/') && !href.startsWith('//')) || href.startsWith('mailto:') ? href : '/'
  const className = secondary ? 'marketing-action marketing-action-secondary' : 'marketing-action'
  const content = <>{children}<span aria-hidden="true">→</span></>
  return href.startsWith('mailto:') ? <a className={className} href={safeHref}>{content}</a> : <Link className={className} href={safeHref}>{content}</Link>
}

function TableBlock({ section }: { section: MarketingSectionData }) {
  if (!section.table) return section.body ? <Content markdown={section.body} className="cms-markdown" /> : null
  return (
    <div className="marketing-table-wrap">
      <table className="marketing-table" aria-label={section.heading}>
        <thead><tr>{section.table.headers.map((header) => <th key={header} scope="col">{header}</th>)}</tr></thead>
        <tbody>{section.table.rows.map((row, rowIndex) => (
          <tr key={`${section.anchor || section.heading}-${rowIndex}`}>
            {row.cells.map((cell, cellIndex) => <td key={`${cellIndex}-${cell}`} data-label={section.table?.headers[cellIndex] || ''}>{cell}</td>)}
          </tr>
        ))}</tbody>
      </table>
    </div>
  )
}

function SectionItems({ section }: { section: MarketingSectionData }) {
  const items = section.items || []
  if (section.layout === 'steps') {
    return <ol className="marketing-steps">{items.map((item, index) => <li key={`${item.title}-${index}`}><span className="step-number">{String(index + 1).padStart(2, '0')}</span><h3>{item.title}</h3>{item.body && <Content markdown={item.body} className="cms-markdown" />}</li>)}</ol>
  }
  if (section.layout === 'faq') {
    return <div className="marketing-faq">{items.map((item, index) => <details key={`${item.title}-${index}`}><summary>{item.title}</summary>{item.body && <Content markdown={item.body} className="cms-markdown" />}</details>)}</div>
  }
  if (section.layout === 'definitions') {
    return <dl className="marketing-definitions">{items.map((item, index) => <div key={`${item.title}-${index}`}><dt>{item.title}</dt><dd>{item.body && <Content markdown={item.body} className="cms-markdown" />}</dd></div>)}</dl>
  }
  if (section.layout === 'timeline') {
    return <ol className="marketing-timeline">{items.map((item, index) => <li key={`${item.title}-${index}`}><h3>{item.title}</h3>{item.body && <Content markdown={item.body} className="cms-markdown" />}</li>)}</ol>
  }
  if (section.layout === 'tags') {
    return <ul className="event-tags">{items.map((item, index) => <li key={`${item.title}-${index}`}>{item.title}</li>)}</ul>
  }
  if (section.layout === 'closing') {
    return <div className="closing-actions">{items.map((item, index) => item.href && item.title ? <InternalAction key={`${item.href}-${index}`} href={item.href} secondary={index > 0}>{item.title}</InternalAction> : null)}</div>
  }
  if (section.layout === 'table') return <TableBlock section={section} />
  if (items.length) {
    const baseClass = section.layout === 'pricing' ? 'pricing-cards' : section.layout === 'columns' ? 'content-columns' : 'content-cards'
    const layoutClass = `${baseClass}${items.length === 3 ? ' grid-three' : ''}`
    return <div className={layoutClass}>{items.map((item, index) => {
      const Icon = item.title ? iconForCard(item.title) : null
      return <article className={section.layout === 'pricing' ? 'plan-card' : 'content-card'} key={`${item.title}-${index}`}>
        {Icon && <Icon className="marketing-card-icon" aria-hidden="true" />}
        {item.title && <h3>{item.title}</h3>}
        {item.body && <Content markdown={item.body} className="cms-markdown" />}
        {item.href && item.actionLabel && <InternalAction href={item.href}>{item.actionLabel}</InternalAction>}
      </article>
    })}</div>
  }
  return section.body ? <Content markdown={section.body} className="cms-markdown" /> : null
}

function MarketingSection({ section, slug }: { section: MarketingSectionData; slug: string }) {
  const id = section.anchor || anchorFor(section.heading)
  const className = `marketing-section marketing-section-${section.layout}`
  return (
    <section className={className} id={id} data-layout={section.layout}>
      <header className="section-heading">
        <h2>{section.heading}</h2>
        {section.intro && <Content markdown={section.intro} className="cms-markdown section-intro" />}
      </header>
      <div className="section-content">
        {section.body && section.layout === 'tags' && <Content markdown={section.body} className="cms-markdown" />}
        <SectionItems section={section} />
        {section.body && section.layout !== 'tags' && section.layout !== 'prose' && <Content markdown={section.body} className="cms-markdown" />}
        {section.snippets?.map((snippet, index) => <CodeBlock key={`${snippet.label || snippet.language}-${index}`} {...snippet} />)}
        {slug === 'security' && section.heading === 'How we protect the platform' && <SecurityVisuals />}
      </div>
    </section>
  )
}

export function MarketingPage({ page, slug }: { page: MarketingPageData; slug: string }) {
  const sections = page.sections || []
  const isDocs = slug === 'docs'
  const hero = (
    <header className="marketing-hero">
      {slug === 'company' && <div className="solana-badge"><SolanaMark />Powered by Solana</div>}
      <p className="marketing-eyebrow">{page.label}</p>
      <h1>{page.title}</h1>
      <Content markdown={page.subtitle} className="marketing-subtitle cms-markdown" />
      {(page.primaryCtaLabel || page.secondaryCtaLabel) && <nav className="marketing-actions" aria-label={`${page.label} actions`}>
        {page.primaryCtaLabel && page.primaryCtaHref && <InternalAction href={page.primaryCtaHref}>{page.primaryCtaLabel}</InternalAction>}
        {page.secondaryCtaLabel && page.secondaryCtaHref && <InternalAction href={page.secondaryCtaHref} secondary>{page.secondaryCtaLabel}</InternalAction>}
      </nav>}
    </header>
  )

  return (
    <main className={`marketing-site${isDocs ? ' docs-page' : ''}${slug === 'product' ? ' product-page' : ''}`}>
      <SiteHeader />
      {isDocs ? (
        <div className="docs-layout">
          <DocsSidebar groups={page.sidebar || []} />
          <article className="docs-article">{hero}{sections.map((section) => <MarketingSection key={section.anchor || section.heading} section={section} slug={slug} />)}</article>
          <DocsToc sections={sections.map((section) => ({ heading: section.heading, id: section.anchor || anchorFor(section.heading) }))} />
        </div>
      ) : (
        <>
          {hero}
          {slug === 'company' && <section className="built-on-solana"><h2>Built on Solana</h2><div>{solanaFeatures.map(({ title, Icon }) => <article key={title}><Icon className="marketing-card-icon" aria-hidden="true" /><h3>{title}</h3></article>)}</div></section>}
          <div className="marketing-content">{sections.map((section) => <MarketingSection key={section.anchor || section.heading} section={section} slug={slug} />)}</div>
        </>
      )}
      <SiteFooter />
    </main>
  )
}
