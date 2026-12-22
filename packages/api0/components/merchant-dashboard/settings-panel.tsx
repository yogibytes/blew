'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, LockKeyhole, ShieldCheck, Wallet } from 'lucide-react'
import { StepUpOtpModal } from '@/components/auth/step-up-otp-modal'
import { Card } from '@/components/ui/card'
import type { KycStatus, OnboardingStep } from '@prisma/client'

type SettingsData = {
  profile: {
    email: string
    country: string
    fullName: string | null
    businessName: string | null
    businessCategory: string | null
    verificationStatus: KycStatus
    onboardingStep: OnboardingStep
  }
  userId: string
  payout: { type: string; maskedDisplay: string } | null
  pendingPayout: { type: string; maskedDisplay: string; effectiveAt: string | null } | null
}

type WalletProvider = {
  connect: () => Promise<{ publicKey: { toString: () => string } }>
  signMessage: (message: Uint8Array, encoding?: 'utf8') => Promise<{ signature: Uint8Array }>
}

declare global {
  interface Window {
    solana?: WalletProvider
  }
}

const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

function encodeBase58(bytes: Uint8Array) {
  const digits = [0]
  for (const byte of bytes) {
    let carry = byte
    for (let index = 0; index < digits.length; index += 1) {
      carry += digits[index] * 256
      digits[index] = carry % 58
      carry = Math.floor(carry / 58)
    }
    while (carry > 0) {
      digits.push(carry % 58)
      carry = Math.floor(carry / 58)
    }
  }
  let leadingZeroes = 0
  while (leadingZeroes < bytes.length && bytes[leadingZeroes] === 0) leadingZeroes += 1
  const encoded = digits.length === 1 && digits[0] === 0 ? '' : digits.reverse().map((digit) => BASE58[digit]).join('')
  return `${'1'.repeat(leadingZeroes)}${encoded}` || '1'
}

export function SettingsPanel({ data }: { data: SettingsData }) {
  const router = useRouter()
  const [stepUpOpen, setStepUpOpen] = useState(false)
  const [stepUpVerified, setStepUpVerified] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const verified = data.profile.verificationStatus === 'VERIFIED'

  async function updatePayout() {
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      const provider = window.solana
      if (!provider) throw new Error('Install or unlock a Solana wallet extension to verify payout ownership.')
      const connection = await provider.connect()
      const address = connection.publicKey.toString()
      const issued = new Date().toISOString()
      const message = `Blew payout wallet verification\nAccount: ${data.userId}\nWallet: ${address}\nIssued: ${issued}`
      const signed = await provider.signMessage(new TextEncoder().encode(message), 'utf8')
      const signature = encodeBase58(signed.signature)
      const response = await fetch('/api/merchant/payouts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ payoutType: 'SOLANA_WALLET', address, proof: { message, signature } }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        if (response.status === 403) setStepUpVerified(false)
        throw new Error(response.status === 403 ? 'A fresh verification code and verified business account are required.' : result.error?.message ?? 'The payout wallet could not be updated.')
      }
      setStepUpVerified(false)
      setSuccess('Wallet ownership verified. The change is scheduled to apply to new payments.')
      router.refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The payout wallet could not be updated.')
    } finally {
      setBusy(false)
    }
  }

  return <div>
    <div className="merchant-page-heading"><div><h2>Settings</h2><p>Business identity and payout routing.</p></div></div>
    <div className="merchant-settings-grid">
      <Card className="merchant-panel merchant-settings-card">
        <h2>Business profile</h2><p>Profile details submitted during merchant onboarding.</p>
        <div className="merchant-profile-grid">
          <label className="merchant-profile-field">Contact name<output>{data.profile.fullName || 'Not provided'}</output></label>
          <label className="merchant-profile-field">Email<output>{data.profile.email}</output></label>
          <label className="merchant-profile-field">Business name<output>{data.profile.businessName || 'Not provided'}</output></label>
          <label className="merchant-profile-field">Country<output>{data.profile.country}</output></label>
          <label className="merchant-profile-field">Category<output>{data.profile.businessCategory || 'Not provided'}</output></label>
          <label className="merchant-profile-field">Verification status<output>{data.profile.verificationStatus.toLowerCase()}</output></label>
        </div>
        <p className="merchant-disabled-note">Profile edits are managed through the verified onboarding process.</p>
      </Card>

      <Card className="merchant-panel merchant-settings-card">
        <div className="merchant-settings-heading"><div><h2>Payout wallet</h2><p>Funds move directly from the customer&apos;s wallet to yours.</p></div><Wallet aria-hidden="true" /></div>
        <div className="merchant-payout-current"><span>Current destination</span><strong>{data.payout?.maskedDisplay ?? 'No wallet on file'}</strong><small>{data.payout?.type === 'SOLANA_WALLET' ? 'Solana wallet' : data.payout?.type === 'BANK' ? 'Bank payout' : 'Not configured'}</small></div>
        {data.pendingPayout && <div className="merchant-pending-payout"><span>Pending change</span><strong>{data.pendingPayout.maskedDisplay}</strong><small>{data.pendingPayout.effectiveAt ? `Effective ${new Date(data.pendingPayout.effectiveAt).toLocaleString()}` : 'Awaiting confirmation'}</small></div>}
        {!verified ? <div className="merchant-key-locked"><LockKeyhole aria-hidden="true" /><strong>Payout changes are locked</strong><p>Complete business verification to update your payout wallet.</p></div> : <>
          {!stepUpVerified
            ? <button type="button" className="merchant-outline-button" onClick={() => setStepUpOpen(true)}><ShieldCheck aria-hidden="true" /> Change payout wallet</button>
            : <div className="merchant-wallet-change"><p>Connect your Solana wallet and sign a short verification message. This change applies to new payments only.</p><button type="button" className="merchant-outline-button" onClick={updatePayout} disabled={busy}>{busy ? 'Verifying wallet…' : 'Connect and sign'}</button></div>}
        </>}
        {error && <p className="merchant-inline-message" role="alert">{error}</p>}
        {success && <p className="merchant-inline-message" role="status"><Check aria-hidden="true" /> {success}</p>}
      </Card>

      <Card className="merchant-panel merchant-settings-card">
        <h2>Business verification</h2>
        <p>{verified ? 'Your business is approved for live mode.' : data.profile.verificationStatus === 'REJECTED' ? 'Update the requested information to continue.' : 'Live mode remains locked while your application is reviewed.'}</p>
        <ol className="merchant-verification-steps">
          <li className="is-complete"><span>✓</span>Account</li>
          <li className="is-complete"><span>✓</span>Business details</li>
          <li className="is-complete"><span>✓</span>Documents</li>
          <li className={verified ? 'is-complete' : 'is-current'}><span>{verified ? '✓' : '•'}</span>{data.profile.verificationStatus === 'REJECTED' ? 'Needs update' : 'Review'}</li>
        </ol>
        {!verified && <p className="merchant-disabled-note">If your application needs an update, contact Blew support for the next step.</p>}
      </Card>

      <Card className="merchant-panel merchant-settings-card">
        <h2>Account security</h2><p>API key creation and payout changes require email verification. Use your account menu to sign out of this session.</p>
        <div className="merchant-security-note"><LockKeyhole aria-hidden="true" /><span>Security management is limited to actions supported by this workspace.</span></div>
      </Card>
    </div>
    {stepUpOpen && <StepUpOtpModal open onClose={() => setStepUpOpen(false)} onVerified={() => { setStepUpOpen(false); setStepUpVerified(true); setError(''); setSuccess('') }} />}
  </div>
}
