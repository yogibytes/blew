import { LoginTabs } from '@/components/auth/login-tabs'

export const metadata = { title: 'Sign in — Blew', description: 'Sign in to manage your Blew account and crypto payments.' }

export default function LoginPage() {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ''
  return <LoginTabs siteKey={siteKey} />
}
