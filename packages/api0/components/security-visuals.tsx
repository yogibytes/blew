const verificationSteps = ['Signature received', 'On-chain fetch', 'Recipient and amount check', 'Token and reference check', 'Finalised', 'Webhook sent']
const layers = ['Keys', 'Accounts', 'Webhooks', 'Data isolation', 'Abuse controls']

export function SecurityVisuals() {
  return (
    <div className="security-visuals">
      <section className="security-panel floating-panel" aria-label="Trust boundaries">
        <h3>Trust boundaries</h3>
        <div className="trust-zones">
          <div><strong>Customer browser</strong><span>Public key</span><span>Session token</span></div>
          <span className="trust-arrow" aria-hidden="true">→</span>
          <div><strong>Merchant server</strong><span>Secret key</span><span>Webhook secret</span></div>
          <span className="trust-arrow" aria-hidden="true">→</span>
          <div><strong>Blew</strong><span>Verification</span><span>Ledger and audit log</span></div>
        </div>
        <p className="funds-flow"><span>Funds flow</span> Wallet → wallet <small>— bypasses Blew</small></p>
      </section>
      <section className="security-panel floating-panel" aria-label="Payment verification flow">
        <h3>Payment verification</h3>
        <ol className="verification-flow">{verificationSteps.map((step, index) => <li key={step}><span>{index + 1}</span><strong>{step}</strong></li>)}</ol>
      </section>
      <div className="security-panel floating-panel holds-panel">
        <section><h3>Blew holds</h3><p><span aria-hidden="true">✓</span> Payment state and event records</p><p><span aria-hidden="true">✓</span> Hashed API keys and account data</p></section>
        <section><h3>Blew does not hold</h3><p><span aria-hidden="true">×</span> Merchant funds</p><p><span aria-hidden="true">×</span> Private keys or seed phrases</p></section>
      </div>
      <section className="security-panel floating-panel protection-panel" aria-label="Protection layers">
        <h3>Protection layers</h3>
        {layers.map((layer) => <div className="protection-row" key={layer}><span>{layer}</span><span className="coverage-level" aria-label="Protection layer described"><i /><i /><i /></span></div>)}
      </section>
    </div>
  )
}
