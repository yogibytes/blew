'use client'

import { useState } from 'react'
import { OtpVerifyForm } from './otp-verify-form'

export function StepUpOtpModal({ open, onClose, onVerified }: { open: boolean; onClose: () => void; onVerified: () => void }) {
  const [requested, setRequested] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!open) return null

  async function requestCode() {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/merchant/step-up/request', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
      if (!response.ok) throw new Error('request')
      setRequested(true)
    } catch { setError('A verification code could not be sent. Please try again.') }
    finally { setBusy(false) }
  }

  async function resendCode() {
    const response = await fetch('/api/merchant/step-up/request', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
    if (!response.ok) throw new Error('resend')
  }

  return <div className="auth-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="auth-card" role="dialog" aria-modal="true" aria-labelledby="step-up-title">
      <div className="auth-row"><p className="auth-kicker">Additional verification</p><button type="button" className="auth-link" onClick={onClose} aria-label="Close verification">Close</button></div>
      <h2 className="auth-title" id="step-up-title">Confirm it&apos;s you</h2>
      <p className="auth-subtitle">Verify your identity to continue with this sensitive action.</p>
      {!requested ? <div className="auth-stack">{error && <p className="auth-error" role="alert">{error}</p>}<button className="auth-button" type="button" onClick={requestCode} disabled={busy}>{busy ? 'Sending…' : 'Send verification code'}</button></div> : <OtpVerifyForm purpose="LOGIN" verifyEndpoint="/api/merchant/step-up/verify" onResend={resendCode} onBack={() => setRequested(false)} onSuccess={onVerified} />}
    </section>
  </div>
}
