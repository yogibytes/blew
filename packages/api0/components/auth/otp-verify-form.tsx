'use client'

import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'

export function OtpVerifyForm({ purpose, onSuccess, onBack, verifyEndpoint, onResend }: { purpose: 'LOGIN' | 'REGISTER_VERIFY'; onSuccess: () => void; onBack: () => void; verifyEndpoint?: string; onResend?: () => Promise<void> }) {
  const [digits, setDigits] = useState(Array(6).fill(''))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [seconds, setSeconds] = useState(60)
  const [locked, setLocked] = useState(false)
  const inputs = useRef<Array<HTMLInputElement | null>>([])
  const endpoint = verifyEndpoint ?? (purpose === 'LOGIN' ? '/api/auth/login/verify-otp' : '/api/auth/register/verify-email')

  useEffect(() => {
    if (seconds <= 0) return
    const timer = window.setTimeout(() => setSeconds((value) => Math.max(value - 1, 0)), 1000)
    return () => window.clearTimeout(timer)
  }, [seconds])

  const update = (index: number, raw: string) => {
    const value = raw.replace(/\D/g, '').slice(-1)
    const next = [...digits]
    next[index] = value
    setDigits(next)
    setError('')
    if (value && index < 5) inputs.current[index + 1]?.focus()
  }

  const paste = (event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault()
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6).split('')
    if (!pasted.length) return
    const next = [...digits]
    pasted.forEach((digit, index) => { next[index] = digit })
    setDigits(next)
    inputs.current[Math.min(pasted.length, 5)]?.focus()
  }

  const handleKey = (event: KeyboardEvent<HTMLInputElement>, index: number) => {
    if (event.key === 'Backspace' && !digits[index] && index > 0) inputs.current[index - 1]?.focus()
    if (event.key === 'ArrowLeft' && index > 0) inputs.current[index - 1]?.focus()
    if (event.key === 'ArrowRight' && index < 5) inputs.current[index + 1]?.focus()
  }

  async function verify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const code = digits.join('')
    if (!/^\d{6}$/.test(code)) { setError('Enter the six-digit code.'); return }
    setBusy(true)
    setError('')
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        if (response.status === 429) {
          const retryAfter = Number(response.headers.get('retry-after'))
          setLocked(true)
          setError(retryAfter > 0 ? `Too many attempts. Try again in ${Math.ceil(retryAfter / 60)} minutes.` : 'Too many attempts. Please try again later.')
        } else setError('Invalid or expired code.')
        return
      }
      onSuccess()
      if (!verifyEndpoint && purpose === 'LOGIN' && typeof data.redirectTo === 'string') window.location.assign(data.redirectTo)
    } catch {
      setError('Verification could not be completed. Try again later.')
    } finally { setBusy(false) }
  }

  async function resend() {
    if (seconds > 0 || busy) return
    setBusy(true)
    setError('')
    try {
      if (onResend) await onResend()
      else {
        const response = await fetch('/api/auth/otp/resend', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ purpose }) })
        if (!response.ok) {
          const retryAfter = Number(response.headers.get('retry-after'))
          if (Number.isFinite(retryAfter) && retryAfter > 0) setSeconds(retryAfter)
          throw new Error('resend')
        }
      }
      setSeconds(60)
      setLocked(false)
    } catch { setError('A new code could not be sent. Please try again.') }
    finally { setBusy(false) }
  }

  return <form className="auth-stack" onSubmit={verify}>
    <p className="auth-help">Enter the six-digit code sent to your email. If it doesn't arrive, check your spam folder and use Resend code. For your security, we never reveal whether an email address has an account.</p>
    <div className="auth-otp" role="group" aria-label="Six-digit verification code">
      {digits.map((digit, index) => <input key={index} ref={(node) => { inputs.current[index] = node }} aria-label={`Digit ${index + 1}`} inputMode="numeric" autoComplete={index === 0 ? 'one-time-code' : 'off'} pattern="[0-9]*" maxLength={1} value={digit} onChange={(event) => update(index, event.target.value)} onPaste={paste} onKeyDown={(event) => handleKey(event, index)} disabled={busy || locked} />)}
    </div>
    {error && <p className="auth-error" role="alert" aria-live="polite">{error}</p>}
    <button className="auth-button" type="submit" disabled={busy || locked}>{busy ? 'Verifying…' : 'Verify code'}</button>
    <div className="auth-row"><button className="auth-link" type="button" onClick={onBack} disabled={busy}>Use a different email</button><button className="auth-link" type="button" onClick={resend} disabled={busy || seconds > 0}>{seconds > 0 ? `Resend code in ${seconds}s` : 'Resend code'}</button></div>
  </form>
}
