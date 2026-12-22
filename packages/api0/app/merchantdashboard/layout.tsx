import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { AuthError, requireSession } from '@/lib/auth/session'
import { DashboardShell } from '@/components/merchant-dashboard/dashboard-shell'
import { DashboardAccessDenied } from '@/components/merchant-dashboard/dashboard-access-denied'
import './dashboard.css'

export const dynamic = 'force-dynamic'
export const revalidate = 0
export const metadata: Metadata = {
  title: 'Merchant dashboard — Blew',
  description: 'Review your non-custodial SOL and USDC payment activity.',
  robots: { index: false, follow: false },
}

export default async function MerchantDashboardLayout({ children }: { children: ReactNode }) {
  let validated: Awaited<ReturnType<typeof requireSession>>
  try {
    validated = await requireSession({ refreshCookie: false })
  } catch (cause) {
    if (cause instanceof AuthError) {
      if (cause.code === 'UNAUTHENTICATED') redirect('/login?callbackUrl=%2Fmerchantdashboard')
      if (cause.code === 'ONBOARDING_REQUIRED') redirect('/register')
      return <DashboardAccessDenied reason={cause.code === 'API_KEY_READ_ONLY' ? 'API-key sessions are read-only. Sign in with your email account to manage merchant settings.' : 'Verify your email and complete onboarding to access the merchant dashboard.'} />
    }
    throw cause
  }

  if (!validated.user.onboardedAt) redirect('/register')
  if (!validated.merchant) return <DashboardAccessDenied reason="A merchant workspace is required to access this dashboard." />

  return (
    <DashboardShell
      email={validated.user.email}
      businessName={validated.merchant.businessName ?? 'Merchant workspace'}
      verificationStatus={validated.merchant.kycStatus}
    >
      {children}
    </DashboardShell>
  )
}
