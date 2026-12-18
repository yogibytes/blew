'use client'

import { useMemo, useState } from 'react'
import { getCountries, type CountryCode } from 'libphonenumber-js'
import { registerStage1Schema } from '@/lib/validations/auth.schema'
import { TurnstileWidget } from './turnstile-widget'
import { OtpVerifyForm } from './otp-verify-form'
import { KycWizard } from './kyc-wizard'

type InitialMerchant = { fullName?: string | null; residentialAddress?: { street?: string; city?: string; state?: string; postalCode?: string; country?: string } | null; mobile?: string | null; businessName?: string | null; businessCategory?: string | null; workDescription?: string | null }
const countries = getCountries().map((code) => ({ code, label: `${new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code} (${code})` })).sort((a, b) => a.label.localeCompare(b.label))

type Props = { siteKey: string; initialMode?: 'register' | 'verify' | 'kyc'; initialStep?: string; initialCountry?: CountryCode; initialMerchant?: InitialMerchant | null }

export function RegisterStage1Form({ siteKey, initialMode = 'register', initialStep = 'STAGE_1_COMPLETE', initialCountry = 'US', initialMerchant = null }: Props) {
  const [mode, setMode] = useState(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [countryQuery, setCountryQuery] = useState(countries.find((item) => item.code === initialCountry)?.label ?? '')
  const [country, setCountry] = useState<CountryCode>(initialCountry)
  const [token, setToken] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState(initialStep)
  const selectedCountry = useMemo(() => countries.find((item) => item.code.toLowerCase() === countryQuery.trim().toLowerCase() || item.label.toLowerCase() === countryQuery.trim().toLowerCase())?.code, [countryQuery])
  const strength = [password.length >= 12, /[a-z]/.test(password) && /[A-Z]/.test(password), /\d/.test(password), /[^a-zA-Z0-9]/.test(password)].filter(Boolean).length

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = registerStage1Schema.safeParse({ email, password, country: selectedCountry, turnstileToken: token })
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Check the information and try again.'); return }
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/auth/register/stage-1', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(parsed.data) })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setError(response.status === 429 ? 'Too many attempts. Please wait before trying again.' : data.error?.message === 'Request could not be verified.' ? 'Security check could not be completed. Please try again.' : 'Account creation could not be completed. Please check your details and try again.')
        setToken('')
        return
      }
      setCountry(parsed.data.country)
      setMode('verify')
    } catch { setError('Account creation could not be completed. Try again later.') }
    finally { setBusy(false) }
  }

  if (mode === 'kyc') return <KycWizard country={country} onboardingStep={step} initialMerchant={initialMerchant} />
  if (mode === 'verify') return <section className="auth-card" aria-labelledby="register-verify-title">
    <p className="auth-kicker">Almost there</p><h1 className="auth-title" id="register-verify-title">Verify your email</h1><p className="auth-subtitle">Check your email for a six-digit code. If it doesn't arrive, you can request another.</p>
    <OtpVerifyForm purpose="REGISTER_VERIFY" onBack={() => { setMode('register'); setPassword(''); setToken('') }} onSuccess={() => { setStep('STAGE_1_COMPLETE'); setMode('kyc') }} />
  </section>

  return <section className="auth-card" aria-labelledby="register-title">
    <p className="auth-kicker">A better way to get paid</p><h1 className="auth-title" id="register-title">Create your account</h1><p className="auth-subtitle">Start accepting crypto payments with a few simple steps.</p>
    <form className="auth-stack" onSubmit={submit}>
      <label className="auth-field"><span className="auth-label">Work email</span><input className="auth-control" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" /></label>
      <label className="auth-field"><span className="auth-label">Password</span><input className="auth-control" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 12 characters" /><span className="auth-help">Use 12 or more characters. Avoid including your email name.</span><span className="auth-meter" aria-label={`Password strength ${strength} of 4`}>{[0, 1, 2, 3].map((part) => <span key={part} className={part < strength ? 'on' : ''} />)}</span></label>
      <label className="auth-field"><span className="auth-label">Country or region</span><input className="auth-control" list="blew-country-list" autoComplete="country-name" value={countryQuery} onChange={(event) => setCountryQuery(event.target.value)} placeholder="Search countries or enter ISO code" aria-describedby="country-help" required /><datalist id="blew-country-list">{countries.map((item) => <option key={item.code} value={item.label} />)}</datalist><span id="country-help" className="auth-help">Used to validate your business details and payout setup.</span></label>
      <TurnstileWidget siteKey={siteKey} onToken={setToken} />
      {error && <p className="auth-error" role="alert" aria-live="polite">{error}</p>}
      <button className="auth-button" type="submit" disabled={busy || !token || !selectedCountry}>{busy ? 'Creating account…' : 'Create account'}</button>
    </form>
    <p className="auth-help" style={{ marginTop: 19, textAlign: 'center' }}>Already have an account? <a className="auth-link" href="/login">Sign in</a></p>
  </section>
}
