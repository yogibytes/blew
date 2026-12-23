'use client'

import { useMemo, useState } from 'react'
import { getCountries, getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js'
import { createPersonalKycSchema, businessKycSchema, bankingKycSchema } from '@/lib/validations/kyc.schema'
import { ApiKeyRevealModal } from './api-key-reveal-modal'

type InitialMerchant = { fullName?: string | null; residentialAddress?: { street?: string; city?: string; state?: string; postalCode?: string; country?: string } | null; mobile?: string | null; businessName?: string | null; businessCategory?: string | null; workDescription?: string | null }
const allCountries = getCountries()
const names = new Intl.DisplayNames(['en'], { type: 'region' })
const countryLabel = (country: CountryCode) => names.of(country) ?? country

export function KycWizard({ country, onboardingStep, initialMerchant }: { country: CountryCode; onboardingStep: string; initialMerchant: InitialMerchant | null }) {
  const initialStage = onboardingStep === 'KYC_BANKING' ? 3 : onboardingStep === 'KYC_BUSINESS' ? 2 : 1
  const [stage, setStage] = useState(initialStage)
  const [fullName, setFullName] = useState(initialMerchant?.fullName ?? '')
  const [street, setStreet] = useState(initialMerchant?.residentialAddress?.street ?? '')
  const [city, setCity] = useState(initialMerchant?.residentialAddress?.city ?? '')
  const [region, setRegion] = useState(initialMerchant?.residentialAddress?.state ?? '')
  const [postalCode, setPostalCode] = useState(initialMerchant?.residentialAddress?.postalCode ?? '')
  const [mobile, setMobile] = useState(initialMerchant?.mobile ?? '')
  const [dialCountry, setDialCountry] = useState<CountryCode>(country)
  const [businessName, setBusinessName] = useState(initialMerchant?.businessName ?? '')
  const [businessCategory, setBusinessCategory] = useState(initialMerchant?.businessCategory ?? '')
  const [workDescription, setWorkDescription] = useState(initialMerchant?.workDescription ?? '')
  const [payoutTab, setPayoutTab] = useState<'wallet' | 'bank'>('bank')
  const [accountHolder, setAccountHolder] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [routingCode, setRoutingCode] = useState('')
  const [walletAddress, setWalletAddress] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const countryCallingCode = useMemo(() => `+${getCountryCallingCode(dialCountry)}`, [dialCountry])
  const stages = ['Personal details', 'Business', 'Payout account', 'Finish']

  async function save(endpoint: string, payload: unknown, nextStage: number) {
    setBusy(true)
    setError('')
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(response.status === 429 ? 'Too many attempts. Please try again later.' : data.error?.message ?? 'Your details could not be saved. Check the information and retry.')
      setStage(nextStage)
      return true
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Your details could not be saved. Please retry.'); return false }
    finally { setBusy(false) }
  }

  async function submitPersonal(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsedPhone = parsePhoneNumberFromString(mobile, dialCountry)
    const fullMobile = parsedPhone?.number ?? (mobile.startsWith('+') ? mobile : `${countryCallingCode}${mobile.replace(/\D/g, '')}`)
    const parsed = createPersonalKycSchema(country).safeParse({ fullName, residentialAddress: { street, city, state: region, postalCode, country }, mobile: fullMobile })
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Check the information and try again.'); return }
    await save('/api/auth/register/kyc/personal', parsed.data, 2)
  }

  async function submitBusiness(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = businessKycSchema.safeParse({ businessName, businessCategory, workDescription })
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Check the information and try again.'); return }
    await save('/api/auth/register/kyc/business', parsed.data, 3)
  }

  async function submitBank(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = bankingKycSchema.safeParse({ payoutType: 'BANK', accountHolder, accountNumber, routingCode })
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Check the information and try again.'); return }
    if (await save('/api/auth/register/kyc/banking', parsed.data, 3)) await finish()
  }

  async function submitWallet(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = bankingKycSchema.safeParse({ payoutType: 'SOLANA_WALLET', address: walletAddress })
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Enter a valid Solana wallet address.'); return }
    if (await save('/api/auth/register/kyc/banking', parsed.data, 3)) await finish()
  }

  async function finish() {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/auth/register/complete', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || typeof data.apiKey !== 'string') throw new Error(data.error?.message ?? 'Registration could not be completed. Try again later.')
      setApiKey(data.apiKey)
      setStage(4)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Registration could not be completed.') }
    finally { setBusy(false) }
  }

  if (stage === 4 && apiKey) return <ApiKeyRevealModal apiKey={apiKey} onContinue={() => { setApiKey(''); window.location.assign('/dashboard') }} />

  return <section className="auth-card auth-card-wide" aria-labelledby="kyc-title">
    <p className="auth-kicker">Account setup</p>
    <h1 className="auth-title" id="kyc-title">Set up your business</h1><p className="auth-subtitle">A few details help us keep payments secure and route your payouts correctly.</p>
    <div className="auth-progress" aria-label={`Step ${stage} of 4`}>{stages.map((label, index) => <span key={label} className={index < stage ? 'on' : ''} />)}</div>
    <p className="auth-step-label">Step {stage} of 4 · {stages[stage - 1]}</p>
    {stage === 1 && <form className="auth-stack" onSubmit={submitPersonal}>
      <label className="auth-field"><span className="auth-label">Full legal name</span><input className="auth-control" autoComplete="name" maxLength={160} required value={fullName} onChange={(event) => setFullName(event.target.value)} /></label>
      <div className="auth-divider" /><p className="auth-label">Residential address · {countryLabel(country)}</p>
      <label className="auth-field"><span className="auth-label">Street address</span><input className="auth-control" autoComplete="address-line1" maxLength={160} required value={street} onChange={(event) => setStreet(event.target.value)} /></label>
      <div className="auth-grid"><label className="auth-field"><span className="auth-label">City</span><input className="auth-control" autoComplete="address-level2" required value={city} onChange={(event) => setCity(event.target.value)} /></label><label className="auth-field"><span className="auth-label">State / province</span><input className="auth-control" autoComplete="address-level1" required value={region} onChange={(event) => setRegion(event.target.value)} /></label><label className="auth-field"><span className="auth-label">Postal code</span><input className="auth-control" autoComplete="postal-code" required value={postalCode} onChange={(event) => setPostalCode(event.target.value)} /></label></div>
      <label className="auth-field"><span className="auth-label">Mobile number</span><div className="auth-grid"><select className="auth-control" aria-label="Phone country dial code" value={dialCountry} onChange={(event) => setDialCountry(event.target.value as CountryCode)}>{allCountries.map((code) => <option key={code} value={code}>{countryLabel(code)} (+{getCountryCallingCode(code)})</option>)}</select><input className="auth-control" type="tel" autoComplete="tel-national" required value={mobile} onChange={(event) => setMobile(event.target.value)} placeholder="Mobile number" /></div><span className="auth-help">Choose the dial code for your number. It must match your registration country.</span></label>
      {error && <p className="auth-error" role="alert" aria-live="polite">{error}</p>}<button className="auth-button" disabled={busy}>{busy ? 'Saving…' : 'Continue'}</button>
    </form>}
    {stage === 2 && <form className="auth-stack" onSubmit={submitBusiness}>
      <label className="auth-field"><span className="auth-label">Business name</span><input className="auth-control" autoComplete="organization" maxLength={180} required value={businessName} onChange={(event) => setBusinessName(event.target.value)} /></label>
      <label className="auth-field"><span className="auth-label">Business category</span><select className="auth-control" required value={businessCategory} onChange={(event) => setBusinessCategory(event.target.value)}><option value="">Select a category</option>{['E-commerce', 'Digital services', 'Software / SaaS', 'Creator / media', 'Professional services', 'Non-profit', 'Other'].map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
      <label className="auth-field"><span className="auth-label">What does your business do?</span><textarea className="auth-control" rows={4} maxLength={2000} required value={workDescription} onChange={(event) => setWorkDescription(event.target.value)} placeholder="Describe your products or services" /><span className="auth-help" aria-live="polite">{workDescription.length} / 2,000 characters</span></label>
      {error && <p className="auth-error" role="alert" aria-live="polite">{error}</p>}<div className="auth-grid"><button type="button" className="auth-button secondary" onClick={() => setStage(1)}>Back</button><button className="auth-button" disabled={busy}>{busy ? 'Saving…' : 'Continue'}</button></div>
    </form>}
    {stage === 3 && <div className="auth-stack">
      <div className="auth-tabs" role="tablist" aria-label="Payout method">
        <button type="button" role="tab"
          aria-selected={payoutTab === 'wallet'}
          className="auth-tab"
          onClick={
            () => setPayoutTab('wallet')
          }>Solana wallet
        </button>

        <button type="button"
          role="tab" aria-selected={payoutTab === 'bank'}
          className="auth-tab"
          onClick={
            () => setPayoutTab('bank')
          }>Bank account
        </button>
      </div>
      {payoutTab === 'wallet' ?
        <form className="auth-stack" onSubmit={submitWallet}>
          <p className="auth-help">Your Solana wallet address will be encrypted and reviewed manually before payouts are enabled.</p>
          <label className="auth-field">
            <span className="auth-label">Solana wallet address</span>
            <input
              className="auth-control"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              inputMode="text"
              minLength={32}
              maxLength={44}
              pattern="[1-9A-HJ-NP-Za-km-z]{32,44}"
              required
              value={walletAddress}
              onChange={(event) => setWalletAddress(event.target.value)}
            />
          </label>
          {error && <p className="auth-error" role="alert" aria-live="polite">{error}</p>}
          <div className="auth-grid">
            <button type="button" className="auth-button secondary" onClick={() => setStage(2)}>Back</button>
            <button className="auth-button" disabled={busy}>{busy ? 'Saving…' : 'Finish setup'}</button>
          </div>
        </form> :
        <form className="auth-stack" onSubmit={submitBank}>
          <p className="auth-help">Bank payout details are encrypted and marked for manual review before payouts are enabled.</p>
          <label className="auth-field"><span className="auth-label">Account holder</span><input className="auth-control" autoComplete="name" maxLength={160} required value={accountHolder} onChange={(event) => setAccountHolder(event.target.value)} /></label>
          <label className="auth-field"><span className="auth-label">Account number</span><input className="auth-control" inputMode="numeric" autoComplete="off" maxLength={64} required value={accountNumber} onChange={(event) => setAccountNumber(event.target.value)} /></label>
          <label className="auth-field"><span className="auth-label">Routing code</span><input className="auth-control" autoComplete="off" maxLength={32} required value={routingCode} onChange={(event) => setRoutingCode(event.target.value)} /></label>
          {error && <p className="auth-error" role="alert" aria-live="polite">{error}</p>}
          <div className="auth-grid">
            <button type="button" className="auth-button secondary" onClick={() => setStage(2)}>Back</button>
            <button className="auth-button" disabled={busy}>{busy ? 'Saving…' : 'Finish setup'}</button>
          </div>
        </form>}
    </div>}
  </section>
}
