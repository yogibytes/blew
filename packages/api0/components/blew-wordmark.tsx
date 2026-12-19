import Link from 'next/link'

export function BlewWordmark({ className = '' }: { className?: string }) {
  return (
    <Link href="/" className={`blew-brand-wordmark ${className}`.trim()} aria-label="Blew home">
      blew
    </Link>
  )
}
