'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { Activity, BookOpen, ChevronLeft, CreditCard, KeyRound, LayoutDashboard, LogOut, Menu, Bell, Settings, X } from 'lucide-react'
import { BlewWordmark } from '@/components/blew-wordmark'

type DashboardShellProps = {
  email: string
  businessName: string
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED'
  children: React.ReactNode
}

const navigation = [
  { label: 'Overview', href: '/merchantdashboard', icon: LayoutDashboard },
  { label: 'Payments', href: '/merchantdashboard/payments', icon: CreditCard },
  { label: 'API keys', href: '/merchantdashboard/api-keys', icon: KeyRound },
  { label: 'Webhooks', href: '/merchantdashboard/webhooks', icon: Activity },
  { label: 'Settings', href: '/merchantdashboard/settings', icon: Settings },
]
const titles: Record<string, string> = {
  '/merchantdashboard': 'Overview',
  '/merchantdashboard/payments': 'Payments',
  '/merchantdashboard/api-keys': 'API keys',
  '/merchantdashboard/webhooks': 'Webhooks',
  '/merchantdashboard/settings': 'Settings',
}

export function DashboardShell({ email, businessName, verificationStatus, children }: DashboardShellProps) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const router = useRouter()
  const verified = verificationStatus === 'VERIFIED'
  const mode = verified && searchParams.get('mode') === 'LIVE' ? 'LIVE' : 'TEST'
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [signOutError, setSignOutError] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const title = titles[pathname] ?? 'Merchant dashboard'

  function modeHref(nextMode: 'TEST' | 'LIVE') {
    const query = new URLSearchParams(searchParams.toString())
    query.set('mode', nextMode)
    return `${pathname}?${query.toString()}`
  }

  async function signOut() {
    if (signingOut) return
    setSigningOut(true)
    setSignOutError('')
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' })
      if (!response.ok) throw new Error('Sign out failed')
      router.replace('/login')
      router.refresh()
    } catch {
      setSignOutError('Could not sign out. Try again.')
      setSigningOut(false)
    }
  }

  function NavigationLinks({ closeMobile = false }: { closeMobile?: boolean }) {
    return <>
      {navigation.map(({ label, href, icon: Icon }) => {
        const active = pathname === href || (href !== '/merchantdashboard' && pathname.startsWith(`${href}/`))
        return <Link key={href} href={`${href}?mode=${mode}`} className={`merchant-nav-link${active ? ' is-active' : ''}`} aria-label={label} aria-current={active ? 'page' : undefined} onClick={() => closeMobile && setMobileOpen(false)}>
          <Icon aria-hidden="true" />
          <span>{label}</span>
        </Link>
      })}
    </>
  }

  return (
    <div className="merchant-app">
      <aside className={`merchant-sidebar${collapsed ? ' is-collapsed' : ''}`} aria-label="Merchant workspace">
        <div className="merchant-brand-row">
          <BlewWordmark className="merchant-wordmark" />
          <button type="button" className="merchant-icon-button merchant-collapse-button" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} onClick={() => setCollapsed((value) => !value)}>
            <ChevronLeft aria-hidden="true" />
          </button>
        </div>
        <p className="merchant-workspace-name">{businessName}</p>
        <nav className="merchant-nav" aria-label="Merchant dashboard">
          <NavigationLinks />
        </nav>
        <div className="merchant-sidebar-bottom">
          <Link href="/docs" className="merchant-nav-link" aria-label="Documentation">
            <BookOpen aria-hidden="true" /><span>Documentation</span>
          </Link>
          <div className="merchant-account">
            <div className="merchant-avatar" aria-hidden="true">{(businessName || 'B').slice(0, 1).toUpperCase()}</div>
            <div className="merchant-account-copy"><span>{email}</span><small>{businessName}</small></div>
            <button type="button" className="merchant-signout" onClick={signOut} disabled={signingOut} aria-label="Sign out">
              <LogOut aria-hidden="true" />
            </button>
          </div>
          {signOutError && <p className="merchant-inline-error" role="alert">{signOutError}</p>}
        </div>
      </aside>

      <div className="merchant-main">
        <header className="merchant-topbar">
          <div className="merchant-title-block">
            <button type="button" className="merchant-icon-button merchant-mobile-menu-button" aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={mobileOpen} aria-controls="merchant-mobile-sheet" onClick={() => setMobileOpen((value) => !value)}>
              {mobileOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            </button>
            <div><p className="merchant-topbar-kicker">MERCHANT WORKSPACE</p><h1>{title}</h1></div>
          </div>
          <div className="merchant-topbar-actions">
            <form action="/merchantdashboard/payments" className="merchant-global-search" role="search">
              <label className="sr-only" htmlFor="merchant-global-search">Search payments</label>
              <input id="merchant-global-search" name="search" type="search" placeholder="Search payments" />
              <input type="hidden" name="mode" value={mode} />
            </form>
            <div className="merchant-mode-switch" role="group" aria-label="Environment">
              <Link href={modeHref('TEST')} aria-current={mode === 'TEST' ? 'true' : undefined} className={mode === 'TEST' ? 'is-selected' : ''}>Test</Link>
              {verified ? <Link href={modeHref('LIVE')} aria-current={mode === 'LIVE' ? 'true' : undefined} className={mode === 'LIVE' ? 'is-selected' : ''}>Live</Link> : <button type="button" disabled aria-describedby="merchant-live-help">Live</button>}{!verified && <span id="merchant-live-help" className="merchant-mode-help">Live after verification</span>}
            </div>
            <Link href="/docs#payments" className="merchant-outline-button merchant-create-button"><span>+ Create payment</span></Link>
            <Link href={`/merchantdashboard/webhooks?mode=${mode}`} className="merchant-icon-button merchant-notifications" aria-label="Webhook status"><Bell aria-hidden="true" /><span className="merchant-notification-dot" aria-hidden="true" /></Link>
          </div>
        </header>

        {mode === 'TEST' && <div className="merchant-test-banner" role="status"><span className="merchant-status-dot" />Test mode · Sample analytics only. Payments are not real.</div>}
        <main className="merchant-content">{children}</main>
      </div>

      {mobileOpen && <div className="merchant-mobile-scrim" onClick={() => setMobileOpen(false)}>
        <nav id="merchant-mobile-sheet" className="merchant-mobile-sheet" aria-label="Mobile merchant navigation" onClick={(event) => event.stopPropagation()}>
          <div className="merchant-mobile-sheet-head"><BlewWordmark className="merchant-wordmark" /><button type="button" className="merchant-icon-button" aria-label="Close navigation" onClick={() => setMobileOpen(false)}><X aria-hidden="true" /></button></div>
          <p className="merchant-workspace-name">{businessName}</p>
          <div className="merchant-nav"><NavigationLinks closeMobile /></div>
          <Link href="/docs" className="merchant-nav-link" onClick={() => setMobileOpen(false)}><BookOpen aria-hidden="true" /><span>Documentation</span></Link>
          <button type="button" className="merchant-mobile-signout" onClick={signOut} disabled={signingOut}><LogOut aria-hidden="true" /> Sign out</button>
        </nav>
      </div>}
    </div>
  )
}
