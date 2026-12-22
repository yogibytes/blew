import Link from 'next/link'

export function DashboardAccessDenied({ reason }: { reason: string }) {
  return (
    <main className="merchant-access-page">
      <div className="merchant-access-card">
        <p className="merchant-eyebrow">BLEW / ACCESS</p>
        <h1>Access unavailable</h1>
        <p>{reason}</p>
        <Link href="/login" className="merchant-outline-button">Return to sign in</Link>
      </div>
    </main>
  )
}
