'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { KeyRound, LockKeyhole, Plus, RotateCw, Trash2 } from 'lucide-react'
import { CopyField } from '@/components/merchant-dashboard/copy-field'
import { ApiKeyRevealModal } from '@/components/auth/api-key-reveal-modal'
import { StepUpOtpModal } from '@/components/auth/step-up-otp-modal'
import { Card } from '@/components/ui/card'

type ApiKeyRecord = { id: string; name: string; prefix: string; environment: 'TEST' | 'LIVE'; scopes: string[]; lastUsedAt: Date | null; revokedAt: Date | null; createdAt: Date }
type Action = { type: 'create'; environment: 'TEST' | 'LIVE'; replacement?: { id: string; prefix: string } } | { type: 'revoke'; id: string; prefix: string }
type ConfirmTarget = { id: string; prefix: string; environment: 'TEST' | 'LIVE'; rolling: boolean }

export function ApiKeysManager({ testKeys, liveKeys, verified }: { testKeys: ApiKeyRecord[]; liveKeys: ApiKeyRecord[]; verified: boolean }) {
  const router = useRouter()
  const [action, setAction] = useState<Action | null>(null)
  const [secret, setSecret] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(null)
  const [revealReplacement, setRevealReplacement] = useState<{ id: string; prefix: string } | null>(null)
  const [confirmation, setConfirmation] = useState('')

  async function runAction(pending: Action) {
    setBusy(true)
    setError('')
    try {
      if (pending.type === 'create') {
        const response = await fetch('/api/merchant/api-keys', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: `${pending.environment === 'TEST' ? 'Test' : 'Live'} key`, environment: pending.environment, scopes: ['dashboard:read', 'payments:write'] }) })
        const result = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(response.status === 403 ? 'Live keys are locked until business verification is complete.' : result.error?.message ?? 'The key could not be created.')
        if (typeof result.apiKey !== 'string') throw new Error('The key could not be created.')
        setRevealReplacement(pending.replacement ?? null)
        setSecret(result.apiKey)
        router.refresh()
      } else {
        const response = await fetch(`/api/merchant/api-keys?id=${encodeURIComponent(pending.id)}`, { method: 'DELETE' })
        if (!response.ok) throw new Error('The key could not be revoked.')
        setConfirmTarget(null)
        setConfirmation('')
        router.refresh()
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The request could not be completed.')
    } finally { setBusy(false) }
  }

  function afterStepUp() {
    const pending = action
    setAction(null)
    if (pending) void runAction(pending)
  }

  function beginRevoke(key: ApiKeyRecord, rolling = false) {
    setConfirmTarget({ id: key.id, prefix: key.prefix, environment: key.environment, rolling })
    setConfirmation('')
  }

  function confirmRevoke() {
    if (!confirmTarget || confirmation !== confirmTarget.prefix) return
    const pending: Action = confirmTarget.rolling
      ? { type: 'create', environment: confirmTarget.environment, replacement: { id: confirmTarget.id, prefix: confirmTarget.prefix } }
      : { type: 'revoke', id: confirmTarget.id, prefix: confirmTarget.prefix }
    setAction(pending)
    setConfirmTarget(null)
  }

  function completeSecretReveal() {
    const replacement = revealReplacement
    setSecret(null)
    setRevealReplacement(null)
    if (replacement) void runAction({ type: 'revoke', ...replacement })
    else router.refresh()
  }

  function renderKeys(keys: ApiKeyRecord[], environment: 'TEST' | 'LIVE') {
    if (!keys.length) return <div className="merchant-key-empty">No {environment.toLowerCase()} keys yet. Create a key to connect your integration.</div>
    return <div className="merchant-key-list">{keys.map((key) => <div className="merchant-key-row" key={key.id}>
      <div><strong>{key.name}{key.revokedAt ? ' · Revoked' : ''}</strong><small>Created {key.createdAt.toLocaleDateString()} · Last used {key.lastUsedAt ? key.lastUsedAt.toLocaleDateString() : 'Never'}</small><div className="merchant-key-prefix">{key.prefix}••••••••</div><div className="merchant-key-scope-list">{key.scopes.map((scope) => <span key={scope}>{scope}</span>)}</div></div>
      <div className="merchant-key-actions"><CopyField value={key.prefix} label="key prefix" />{!key.revokedAt && <><button type="button" className="merchant-action-button" onClick={() => beginRevoke(key, true)} aria-label={`Roll key ${key.prefix}`}><RotateCw aria-hidden="true" /> Roll</button><button type="button" className="merchant-action-button" onClick={() => beginRevoke(key)} aria-label={`Revoke key ${key.prefix}`}><Trash2 aria-hidden="true" /> Revoke</button></>}</div>
    </div>)}</div>
  }

  return <div className="merchant-keys-page">
    <div className="merchant-page-heading"><div><h2>API keys</h2><p>Manage credentials used by your server-side integration.</p></div><span className="merchant-sample-note">Secrets shown once</span></div>
    <div className="merchant-inline-banner"><LockKeyhole aria-hidden="true" /><p>Secret keys stay on your server. Blew does not custody or route your customers&apos; funds.</p></div>
    {error && <p className="merchant-inline-message" role="alert">{error}</p>}
    <div className="merchant-key-grid">
      <Card className="merchant-panel merchant-key-card">
        <div className="merchant-key-top"><div><h2>Test keys</h2><p>Create credentials for devnet and sample transactions.</p></div><KeyRound aria-hidden="true" /></div>
        {renderKeys(testKeys, 'TEST')}
        <button type="button" className="merchant-outline-button merchant-key-create-button" onClick={() => setAction({ type: 'create', environment: 'TEST' })} disabled={busy}><Plus aria-hidden="true" /> Create test key</button>
      </Card>
      <Card className="merchant-panel merchant-key-card">
        <div className="merchant-key-top"><div><h2>Live keys</h2><p>Credentials for verified production payments.</p></div><KeyRound aria-hidden="true" /></div>
        {!verified ? <div className="merchant-key-locked"><LockKeyhole aria-hidden="true" /><strong>Live keys are locked</strong><p>Complete business verification before creating or using live credentials.</p></div> : <>{renderKeys(liveKeys, 'LIVE')}<button type="button" className="merchant-outline-button merchant-key-create-button" onClick={() => setAction({ type: 'create', environment: 'LIVE' })} disabled={busy}><Plus aria-hidden="true" /> Create live key</button></>}
      </Card>
    </div>
    <Card className="merchant-panel merchant-key-origins"><h2>Allowed origins</h2><p id="origin-service-note">Public checkout origins are not configured in this workspace yet. Keep secret keys on your server and never put them in browser code.</p><div className="merchant-key-origin-example"><code>https://your-store.example</code><button type="button" className="merchant-action-button" disabled aria-describedby="origin-service-note">Add origin</button></div></Card>
    {confirmTarget && <div className="merchant-app-modal-scrim"><section className="merchant-app-modal" role="dialog" aria-modal="true" aria-labelledby="revoke-key-title"><p className="merchant-eyebrow">DESTRUCTIVE ACTION</p><h2 id="revoke-key-title">{confirmTarget.rolling ? 'Roll API key?' : 'Revoke API key?'}</h2><p>{confirmTarget.rolling ? 'A replacement will be created. The old key will be revoked after you store the new secret.' : 'This key will stop working immediately.'} Type its prefix to confirm.</p><label className="merchant-profile-field">Key prefix<input className="merchant-input" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="off" /></label><div className="merchant-modal-actions"><button type="button" className="merchant-action-button" onClick={() => { setConfirmTarget(null); setConfirmation('') }}>Cancel</button><button type="button" className="merchant-outline-button" disabled={confirmation !== confirmTarget.prefix} onClick={confirmRevoke}>Continue to verification</button></div></section></div>}
    {action && <StepUpOtpModal open onClose={() => setAction(null)} onVerified={afterStepUp} />}
    {secret && <ApiKeyRevealModal apiKey={secret} onContinue={completeSecretReveal} />}
    {busy && <p className="merchant-inline-message" role="status">Updating API keys…</p>}
  </div>
}
