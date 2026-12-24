import Link from 'next/link'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { MetricCard } from '@/components/merchant-dashboard/metric-card'
import { PaymentStatusChart, PaymentVolumeChart } from '@/components/merchant-dashboard/dashboard-charts'
import { StatusPill } from '@/components/merchant-dashboard/status-pill'
import { getOverviewData } from '@/lib/merchant/data'
import type { PaymentStatus } from '@/lib/merchant/mock-data'

export const dynamic = 'force-dynamic'

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default async function MerchantOverviewPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const data = await getOverviewData(params.mode)
  return (
    <div className="merchant-overview">
      <div className="merchant-page-heading">
        <div><h2>Payment activity</h2><p>Non-custodial payments, settled directly to your wallet.</p></div>
        {data.isSample && <span className="merchant-sample-note">Sample data</span>}
      </div>

      {!data.verified && <section className="merchant-verification-banner" aria-labelledby="merchant-verification-title">
        <div className="merchant-verification-copy"><ShieldCheck aria-hidden="true" /><div><strong id="merchant-verification-title">Complete business verification to enable live payments</strong><p>{data.verificationStatus === 'REJECTED' ? 'Your submission needs an update before live mode can be unlocked.' : 'Your workspace is in Test mode until verification is approved.'}</p></div></div>
        <Link href="/merchantdashboard/settings" className="merchant-outline-button">Review verification <ArrowRight aria-hidden="true" /></Link>
      </section>}

      <div className="merchant-stat-grid">
        {data.stats.map((stat) => <MetricCard key={stat.id} label={stat.label} value={stat.value} delta={stat.delta} values={stat.values} />)}
      </div>

      <div className="merchant-dashboard-grid">
        <Card className="merchant-panel">
          <div className="merchant-panel-heading"><div><h2>Payment volume</h2><p>USD value over time</p></div>{data.isSample && <span className="merchant-sample-note">Test</span>}</div>
          {data.isSample ? <PaymentVolumeChart data={data.volumeSeries} /> : <div className="merchant-empty-state"><div><h3>No live payment activity yet</h3><p>Live analytics will appear when your verified account receives live payments.</p></div></div>}
        </Card>
        <Card className="merchant-panel">
          <div className="merchant-panel-heading"><div><h2>Payments by status</h2><p>30-day payment count</p></div></div>
          {data.isSample && data.statusSummary.length ? <PaymentStatusChart data={data.statusSummary as Array<{ status: PaymentStatus; label: string; value: number }>} /> : <div className="merchant-empty-state"><div><h3>No status data</h3><p>There are no payments in this environment yet.</p></div></div>}
        </Card>
      </div>

      <div className="merchant-lower-grid">
        <Card className="merchant-panel">
          <div className="merchant-panel-heading"><div><h2>Recent payments</h2><p>Most recent payment attempts</p></div><Link className="merchant-text-link" href={`/merchantdashboard/payments?mode=${data.mode}`}>View all <ArrowRight aria-hidden="true" /></Link></div>
          {data.payments.length ? <div className="merchant-table-wrap"><table className="merchant-table"><thead><tr><th>Payment</th><th>Reference</th><th>Amount</th><th>Status</th><th>Created</th></tr></thead><tbody>
            {data.payments.map((payment) => <tr key={payment.id}>
              <td data-label="Payment"><Link className="merchant-id-link" href={`/merchantdashboard/payments?mode=${data.mode}&paymentId=${encodeURIComponent(payment.id)}`}>{payment.id}</Link></td>
              <td data-label="Reference">{payment.reference}</td><td data-label="Amount">{payment.amount} {payment.currency}</td><td data-label="Status"><StatusPill status={payment.status} /></td><td data-label="Created">{payment.createdAt}</td>
            </tr>)}
          </tbody></table></div> : <div className="merchant-empty-state"><div><h3>No payments yet</h3><p>New transactions for this environment will appear here.</p></div></div>}
        </Card>

        <Card className="merchant-panel">
          <div className="merchant-panel-heading"><div><h2>Webhook health</h2><p>Delivery performance · last 24 hours</p></div><Link className="merchant-text-link" href={`/merchantdashboard/webhooks?mode=${data.mode}`}>Details <ArrowRight aria-hidden="true" /></Link></div>
          <div className="merchant-webhook-health"><strong className="merchant-health-number">{data.webhookHealth.successRate}</strong><p className="merchant-health-caption">successful deliveries</p><div className="merchant-health-row"><span>Failed in the last day</span><strong>{data.webhookHealth.failedLastDay}</strong></div><div className="merchant-health-row"><span>Total attempts</span><strong>{data.webhookHealth.totalLastDay}</strong></div></div>
          {data.isSample && <p className="merchant-demo-caption">Illustrative Test data. Webhook delivery is not connected to a service yet.</p>}
        </Card>
      </div>
    </div>
  )
}
