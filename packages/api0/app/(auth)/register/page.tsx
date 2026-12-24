import { redirect } from 'next/navigation'
import { validateSession } from '@/lib/auth/session'
import { RegisterStage1Form } from '@/components/auth/register-stage1-form'
import type { CountryCode } from 'libphonenumber-js'

type MerchantPrefill = { fullName?: string | null; residentialAddress?: { street?: string; city?: string; state?: string; postalCode?: string; country?: string } | null; mobile?: string | null; businessName?: string | null; businessCategory?: string | null; workDescription?: string | null }

export const metadata = { title: 'Create an account — Blew', description: 'Create your Blew account and start accepting crypto payments.' }

export default async function RegisterPage() {
  const session = await validateSession().catch(() => null)
  if (session?.user.onboardedAt) redirect('/dashboard')
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ''
  const initialMode = session ? (session.user.emailVerifiedAt ? 'kyc' : 'verify') : 'register'
  const initialMerchant = session?.merchant as MerchantPrefill | null
  return <RegisterStage1Form siteKey={siteKey} initialMode={initialMode} initialStep={session?.user.onboardingStep ?? 'STAGE_1_COMPLETE'} initialCountry={(session?.user.country ?? 'US') as CountryCode} initialMerchant={initialMerchant} />
}
