'use client'

import { useState } from 'react'

export function ApiKeyRevealModal({ apiKey, onContinue }: { apiKey: string; onContinue: () => void }) {
  const [copied, setCopied] = useState(false)
  const [acknowledged, setAcknowledged] = useState(false)

  async function copyKey() {
    try {
      await navigator.clipboard.writeText(apiKey)
      setCopied(true)
    } catch { setCopied(false) }
  }

  return <div className="auth-overlay" role="presentation">
    <section className="auth-card" role="dialog" aria-modal="true" aria-labelledby="key-title">
      <p className="auth-kicker">One-time display</p>
      <h1 className="auth-title" id="key-title">Your API key</h1>
      <p className="auth-subtitle">Save this key somewhere secure. It will only be shown once and cannot be recovered.</p>
      <div className="auth-success-key" aria-label="Your API key">{apiKey}</div>
      <div className="auth-stack" style={{ marginTop: 18 }}>
        <button className="auth-button secondary" type="button" onClick={copyKey}>{copied ? 'Copied to clipboard' : 'Copy key'}</button>
        <label className="auth-checkbox"><input className="auth-check" type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} /><span>I have copied and stored this key somewhere safe.</span></label>
        <button className="auth-button" type="button" disabled={!acknowledged} onClick={onContinue}>Continue to dashboard</button>
      </div>
    </section>
    <style>{`.auth-overlay{position:fixed;inset:0;z-index:20;display:grid;place-items:center;overflow:auto;background:rgba(0,0,0,.82);padding:20px;backdrop-filter:blur(8px)}.auth-overlay .auth-card{max-height:calc(100svh - 40px);overflow:auto}`}</style>
  </div>
}
