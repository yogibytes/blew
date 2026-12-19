'use client'

import { useEffect, useMemo, useState } from 'react'

type TocItem = { id: string; heading: string }

export function DocsToc({ sections }: { sections: TocItem[] }) {
  const [activeId, setActiveId] = useState(sections[0]?.id || '')
  const [progress, setProgress] = useState(0)
  const ids = useMemo(() => sections.map((section) => section.id), [sections])

  useEffect(() => {
    const elements = ids.map((id) => document.getElementById(id)).filter((element): element is HTMLElement => Boolean(element))
    const scrollRoot = document.querySelector('.marketing-site')
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
      if (visible[0]?.target.id) setActiveId(visible[0].target.id)
    }, { root: scrollRoot, rootMargin: '-20% 0px -70% 0px' })
    elements.forEach((element) => observer.observe(element))

    const updateProgress = () => {
      const article = document.querySelector('.docs-article')
      if (!article) return
      const container = document.querySelector('.marketing-site')
      if (!container) return
      const scrollable = container.scrollHeight - container.clientHeight
      const progressed = scrollable > 0 ? Math.min(1, Math.max(0, container.scrollTop / scrollable)) : 0
      setProgress(progressed)
    }
    const scrollContainer = document.querySelector('.marketing-site')
    scrollContainer?.addEventListener('scroll', updateProgress, { passive: true })
    updateProgress()
    return () => { observer.disconnect(); scrollContainer?.removeEventListener('scroll', updateProgress) }
  }, [ids])

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('docs-active-section', { detail: activeId }))
  }, [activeId])

  return (
    <nav className="docs-toc" aria-label="On this page">
      <h2>On this page</h2>
      <div className="docs-toc-rail" aria-hidden="true"><span style={{ height: `${progress * 100}%` }} /><i style={{ top: `${(sections.findIndex((item) => item.id === activeId) / Math.max(1, sections.length - 1)) * 100}%` }} /></div>
      <ul>{sections.map((section) => <li key={section.id} className={activeId === section.id ? 'is-active' : ''}><a href={`#${section.id}`} onClick={(event) => {
        event.preventDefault()
        setActiveId(section.id)
        history.replaceState(null, '', `#${section.id}`)
        document.getElementById(section.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }}>{section.heading}</a></li>)}</ul>
    </nav>
  )
}
