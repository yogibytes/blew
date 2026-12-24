import Link from 'next/link'
import { ExternalLink, X } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { WebhookDeliveryChart } from '@/components/merchant-dashboard/dashboard-charts'
import { getWebhooksData } from '@/lib/merchant/data'

export const dynamic = 'force-dynamic'
type SearchParams = Promise<Record<string, string | string[] | undefined>>
const eventTypes = ['payment.paid', 'payment.expired', 'payment.mismatch', 'payment.paid_late', 'payment.refunded']

export default async function WebhooksPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const data = await getWebhooksData(Array.isArray(params.mode) ? params.mode[0] : params.mode)
  const selectedId = Array.isArray(params.eventId) ? params.eventId[0] : params.eventId
  const selected = data.deliveries.find((item) => item.id === selectedId)
  const mode = data.mode
  const deliveryHref = (id?: string) => `/merchantdashboard/webhooks?mode=${mode}${id ? `&eventId=${encodeURIComponent(id)}` : ''}`
  return <div>
    <div className="merchant-page-heading"><div><h2>Webhooks</h2><p>Inspect delivery health and configured events.</p></div>{data.isSample && <span className="merchant-sample-note">Sample data</span>}</div>
    <div className="merchant-webhook-summary"><Card className="merchant-panel merchant-webhook-stat"><span>Delivery success</span><strong>{data.isSample ? `${data.health.delivered}%` : '—'}</strong></Card><Card className="merchant-panel merchant-webhook-stat"><span>Failed · 24h</span><strong>{data.health.failed}</strong></Card><Card className="merchant-panel merchant-webhook-stat"><span>Retrying</span><strong>{data.health.retrying}</strong></Card></div>
    <div className="merchant-webhook-endpoint">
      <Card className="merchant-panel merchant-settings-card"><h2>Endpoint</h2><p>Delivery configuration is not connected to a persisted webhook service yet.</p><label className="merchant-profile-field" htmlFor="webhook-url">Endpoint URL<input id="webhook-url" className="merchant-input" type="url" placeholder="https://your-server.example/webhooks/blew" disabled /></label><fieldset className="merchant-webhook-events"><legend>Subscribed events</legend>{eventTypes.map((event) => <label className="merchant-event-option" key={event}><input type="checkbox" disabled />{event}</label>)}</fieldset><label className="merchant-profile-field">Signing secret<output>Not configured</output></label><button type="button" className="merchant-outline-button" disabled aria-describedby="webhook-service-note">Send test event</button><p id="webhook-service-note" className="merchant-disabled-note">Signing secret rotation and delivery actions are unavailable until webhook storage and signing are configured.</p></Card>
      <Card className="merchant-panel"><div className="merchant-panel-heading"><div><h2>Deliveries per day</h2><p>Delivered and failed events</p></div></div>{data.isSample ? <WebhookDeliveryChart data={data.series} /> : <div className="merchant-empty-state"><div><h3>No live delivery data</h3><p>Live webhook performance will appear after an endpoint is configured.</p></div></div>}</Card>
    </div>
    <div className={selected ? 'merchant-payment-layout' : ''}>
      <Card className="merchant-panel merchant-table-panel"><div className="merchant-panel-heading"><div><h2>Delivery log</h2><p>{data.deliveries.length} recent sample deliveries</p></div></div>
        {data.deliveries.length ? <div className="merchant-table-wrap merchant-table-scroll"><table className="merchant-table merchant-payments-table"><thead><tr><th>Event ID</th><th>Type</th><th>Payment</th><th>Status code</th><th>Attempts</th><th>Next retry</th><th>Time</th><th>State</th></tr></thead><tbody>{data.deliveries.map((delivery) => <tr key={delivery.id}><td data-label="Event ID"><Link className="merchant-id-link" href={deliveryHref(delivery.id)}>{delivery.id}</Link></td><td data-label="Type">{delivery.type}</td><td data-label="Payment">{delivery.payment}</td><td data-label="Status code">{delivery.statusCode}</td><td data-label="Attempts">{delivery.attempts}</td><td data-label="Next retry">{delivery.nextRetry}</td><td data-label="Time">{delivery.time}</td><td data-label="State"><span className={`merchant-status-pill ${delivery.status === 'delivered' ? 'status-paid' : delivery.status === 'failed' ? 'status-failed' : 'status-retrying'}`}>{delivery.status}</span></td></tr>)}</tbody></table></div> : <div className="merchant-empty-state"><div><h3>No webhook deliveries</h3><p>Delivery attempts for this environment will appear here.</p></div></div>}
      </Card>
      {selected && <aside className="merchant-panel merchant-payment-drawer" aria-label={`Webhook delivery ${selected.id}`}><div className="merchant-drawer-header"><div><h2>Delivery details</h2><p>{selected.id}</p></div><Link className="merchant-drawer-close" href={deliveryHref()} aria-label="Close delivery details"><X aria-hidden="true" /></Link></div><dl className="merchant-detail-list"><div><dt>Event type</dt><dd>{selected.type}</dd></div><div><dt>Payment</dt><dd>{selected.payment}</dd></div><div><dt>Response code</dt><dd>{selected.statusCode}</dd></div><div><dt>Attempts</dt><dd>{selected.attempts}</dd></div><div><dt>State</dt><dd>{selected.status}</dd></div></dl><h3 className="merchant-subsection-title">Request headers</h3><pre className="merchant-code-json">{JSON.stringify({ 'content-type': 'application/json', 'x-blew-event': selected.type, 'x-blew-signature': 'whsig_demo_not-a-real-signature' }, null, 2)}</pre><h3 className="merchant-subsection-title">Example request payload</h3><pre className="merchant-code-json">{JSON.stringify({ id: selected.id, type: selected.type, payment: selected.payment, sample: true }, null, 2)}</pre><h3 className="merchant-subsection-title">Example response</h3><pre className="merchant-code-json">{JSON.stringify({ status: selected.statusCode, body: selected.status === 'delivered' ? 'ok' : 'retry scheduled' }, null, 2)}</pre><p id="webhook-replay-note" className="merchant-disabled-note">This is synthetic delivery data; replay and signing details are not connected.</p><button type="button" className="merchant-outline-button" disabled aria-describedby="webhook-replay-note">Replay delivery</button><a className="merchant-text-link" href="/docs" >Webhook documentation <ExternalLink aria-hidden="true" /></a></aside>}
    </div>
    <p className="merchant-demo-caption">Test-mode records are invented examples. No webhook was sent by this dashboard.</p>
  </div>
}
