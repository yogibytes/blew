'use client'

import Link from 'next/link'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import { useState } from 'react'
import { BlewWordmark } from '@/components/blew-wordmark'

const links = [['Product', '/product'], ['Developers', '/developers'], ['Pricing', '/pricing'], ['Security', '/security'], ['Company', '/company'], ['Docs', '/docs']]

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <>
      <header className="site-header">
        <BlewWordmark className="brand" />
        <nav className="header-nav">
          <Link href="/login">Dashboard <ArrowUpRight /></Link>
          <Link href="/register" className="outline-link">Get Started <ArrowUpRight /></Link>
        </nav>
        <button className="menu-button" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
          {menuOpen ? <X /> : <Menu />}
        </button>
      </header>
      {menuOpen && (
        <nav className="mobile-menu" aria-label="Mobile navigation">
          {links.map(([label, href]) => <Link key={href} href={href} onClick={() => setMenuOpen(false)}>{label}</Link>)}
          <Link href="/login" onClick={() => setMenuOpen(false)}>Dashboard</Link>
          <Link href="/register" onClick={() => setMenuOpen(false)}>Get Started</Link>
        </nav>
      )}
    </>
  )
}
