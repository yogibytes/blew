import { LoginTabs } from '@/components/auth/login-tabs'
import { AuthComingSoon } from '@/components/auth/auth-coming-soon'
import { authEnabled } from '@/lib/auth/availability'

export const metadata = authEnabled
  ? { title: 'Sign in — Blew', description: 'Sign in to manage your Blew account and crypto payments.' }
  : { title: 'Coming soon — Blew', description: 'Authentication is coming soon.' }

export default function LoginPage() {
  if (!authEnabled) return <AuthComingSoon />

  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ''
  return <LoginTabs siteKey={siteKey} />
}
