'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'

type DocsGroup = { title: string; items: Array<{ label: string; href: string }> }

export function DocsSidebar({ groups }: { groups: DocsGroup[] }) {
  const [query, setQuery] = useState('')
  const [activeSection, setActiveSection] = useState('')
  useEffect(() => {
    const update = (event: Event) => setActiveSection((event as CustomEvent<string>).detail)
    window.addEventListener('docs-active-section', update)
    return () => window.removeEventListener('docs-active-section', update)
  }, [])
  const visibleGroups = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    if (!normalizedQuery) return groups
    return groups
      .map((group) => ({ ...group, items: group.items.filter((item) => item.label.toLowerCase().includes(normalizedQuery)) }))
      .filter((group) => group.items.length > 0)
  }, [groups, query])

  return (
    <aside className="docs-sidebar" aria-label="Documentation navigation">
      <label className="docs-search-label" htmlFor="docs-search">Search documentation</label>
      <input id="docs-search" className="docs-search" type="search" placeholder="Search docs" value={query} onChange={(event) => setQuery(event.target.value)} />
      <nav>
        {visibleGroups.length ? visibleGroups.map((group) => (
          <section className="docs-nav-group" key={group.title}>
            <h2>{group.title}</h2>
            <ul>{group.items.map((item) => <li key={item.href}><Link href={item.href} className={item.href.split('#')[1] === activeSection ? 'is-active' : undefined}>{item.label}</Link></li>)}</ul>
          </section>
        )) : <p className="docs-search-empty">No matching topics.</p>}
      </nav>
    </aside>
  )
}
