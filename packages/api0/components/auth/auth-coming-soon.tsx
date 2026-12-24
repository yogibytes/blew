import Link from 'next/link'

export function AuthComingSoon() {
  return (
    <article className="auth-card" aria-labelledby="auth-coming-soon-title">
      <p className="auth-kicker">Coming soon</p>
      <h1 className="auth-title" id="auth-coming-soon-title">Authentication is on the way.</h1>
      <p className="auth-subtitle">
        We&apos;re putting the finishing touches on Blew. Sign-in and account creation aren&apos;t available yet.
      </p>
      <Link href="/" className="auth-link">Return to Blew</Link>
    </article>
  )
}
