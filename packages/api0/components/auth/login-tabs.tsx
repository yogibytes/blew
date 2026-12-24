'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { loginCredentialsSchema, apiKeyLoginSchema } from '@/lib/validations/auth.schema'
import { TurnstileWidget } from './turnstile-widget'
import { OtpVerifyForm } from './otp-verify-form'

export function LoginTabs({ siteKey }: { siteKey: string }) {
  const [tab, setTab] = useState<'email' | 'api'>('email')
  const [stage, setStage] = useState<'credentials' | 'otp'>('credentials')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [token, setToken] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const schema = tab === 'email' ? loginCredentialsSchema : apiKeyLoginSchema
    const payload = tab === 'email' ? { email, password, turnstileToken: token } : { apiKey, turnstileToken: token }
    const parsed = schema.safeParse(payload)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the information and try again.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const response = await fetch(tab === 'email' ? '/api/auth/login/credentials' : '/api/auth/login/api-key', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(parsed.data),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setError(response.status === 429
          ? 'Too many attempts. Please wait before trying again.'
          : response.status === 503 && tab === 'email'
            ? 'Email verification is temporarily unavailable. Please try again later.'
            : tab === 'email' ? 'Invalid email or password.' : 'Invalid or expired API key.')
        setToken('')
        return
      }
      if (tab === 'email') {
        setEmail(email.trim())
        setStage('otp')
      } else {
        window.location.assign(typeof data.redirectTo === 'string' ? data.redirectTo : '/dashboard')
      }
    } catch { setError('Sign-in could not be completed. Try again later.') }
    finally { setBusy(false) }
  }

  if (stage === 'otp') return <section className="auth-card" aria-labelledby="login-title">
    <p className="auth-kicker">Welcome back</p><h1 className="auth-title" id="login-title">Check your email</h1><p className="auth-subtitle">A verification code is on its way. Enter it below to continue.</p>
    <OtpVerifyForm purpose="LOGIN" onBack={() => { setStage('credentials'); setPassword(''); setToken(''); setError('') }} onSuccess={() => undefined} />
  </section>

  return <section className="auth-card" aria-labelledby="login-title">
    <p className="auth-kicker">Your payments start here</p><h1 className="auth-title" id="login-title">Sign in to Blew</h1><p className="auth-subtitle">Choose how you want to access your account.</p>
    <div className="auth-tabs" role="tablist" aria-label="Sign-in method">
      <button type="button" role="tab" id="email-tab" aria-controls="login-panel" aria-selected={tab === 'email'} className="auth-tab" onClick={() => { setTab('email'); setError(''); setToken('') }}>Email</button>
      <button type="button" role="tab" id="api-tab" aria-controls="login-panel" aria-selected={tab === 'api'} className="auth-tab" onClick={() => { setTab('api'); setError(''); setToken('') }}>API key</button>
    </div>
    <form id="login-panel" role="tabpanel" aria-labelledby={tab === 'email' ? 'email-tab' : 'api-tab'} className="auth-stack" onSubmit={submit}>
      {tab === 'email' ? <>
        <label className="auth-field"><span className="auth-label">Email address</span><input className="auth-control" type="email" name="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" /></label>
        <label className="auth-field"><span className="auth-label">Password</span><input className="auth-control" type="password" name="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Your password" /></label>
      </> : <>
        <label className="auth-field"><span className="auth-label">API key</span><input className="auth-control" type="password" name="apiKey" autoComplete="off" spellCheck={false} required value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder="mk_live_…" /></label>
        <p className="auth-help">API-key sessions are read-only. Sign in with email to manage your account.</p>
      </>}
      <TurnstileWidget siteKey={siteKey} onToken={setToken} />
      {error && <p className="auth-error" role="alert" aria-live="polite">{error}</p>}
      <Button type="submit" disabled={busy || !token} className="auth-button">{busy ? 'Signing in…' : tab === 'email' ? 'Continue' : 'Sign in'}</Button>
    </form>
    <p className="auth-help" style={{ marginTop: 19, textAlign: 'center' }}>New to Blew? <a className="auth-link" href="/register">Create an account</a></p>
  </section>
}
