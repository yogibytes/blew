import Link from 'next/link'
import { ArrowLeft, ArrowRight, ExternalLink, X } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { CodeBlock } from '@/components/code-block'
import { StatusPill } from '@/components/merchant-dashboard/status-pill'
import { CopyField } from '@/components/merchant-dashboard/copy-field'
import { getPaymentsData } from '@/lib/merchant/data'
import type { PaymentStatus } from '@/lib/merchant/mock-data'

export const dynamic = 'force-dynamic'
type SearchParams = Promise<Record<string, string | string[] | undefined>>
const statusLabels: Record<PaymentStatus, string> = { paid: 'Paid', processing: 'Processing', expired: 'Expired', mismatch: 'Mismatch', paid_late: 'Paid late', refunded: 'Refunded' }
const single = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value

export default async function PaymentsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const selectedStatuses = (Array.isArray(params.status) ? params.status : params.status ? [params.status] : []).filter((value): value is PaymentStatus => Object.hasOwn(statusLabels, value))
  const data = await getPaymentsData({ mode: params.mode, search: single(params.search), status: selectedStatuses, currency: single(params.currency), range: single(params.range), page: single(params.page), pageSize: single(params.pageSize), paymentId: single(params.paymentId) })
  const search = single(params.search) ?? ''
  const currency = single(params.currency) ?? 'ALL'
  const range = single(params.range) === '7D' || single(params.range) === '90D' ? single(params.range)! : '30D'
  const pageSize = single(params.pageSize) === '16' ? '16' : '8'
  const query = new URLSearchParams({ mode: data.mode })
  if (search) query.set('search', search)
  selectedStatuses.forEach((status) => query.append('status', status))
  if (currency !== 'ALL') query.set('currency', currency)
  query.set('pageSize', pageSize)
  query.set('range', range)
  const exportQuery = new URLSearchParams(query)
  const exportHref = `/api/merchant/payments/export?${exportQuery.toString()}`
  const selected = data.selectedPayment
  const signatureUrl = selected ? `https://solscan.io/tx/${encodeURIComponent(selected.signature)}?cluster=${data.mode === 'TEST' ? 'devnet' : 'mainnet-beta'}` : ''

  return (
    <div>
      <div className="merchant-page-heading"><div><h2>Payments</h2><p>Review payment attempts and their on-chain status.</p></div><div className="merchant-page-heading-actions">{data.isSample && <span className="merchant-sample-note">Sample data</span>}<a className="merchant-outline-button merchant-export-link" href={exportHref}>Export CSV</a></div></div>

      <Card className="merchant-panel merchant-filter-panel">
        <form action="/merchantdashboard/payments" method="get" className="merchant-filter-row">
          <input type="hidden" name="mode" value={data.mode} />
          <label>Search by payment or reference<input name="search" type="search" defaultValue={search} placeholder="pay_demo… or ORD-2048" maxLength={80} /></label>
          <label>Status<select name="status" multiple defaultValue={selectedStatuses} aria-label="Filter by one or more payment statuses">{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label>Currency<select name="currency" defaultValue={currency}><option value="ALL">All currencies</option><option value="SOL">SOL</option><option value="USDC">USDC</option></select></label>
          <label>Date range<select name="range" defaultValue={single(params.range) ?? '30D'}><option value="7D">Last 7 days</option><option value="30D">Last 30 days</option><option value="90D">Last 90 days</option></select></label>
          <label>Page size<select name="pageSize" defaultValue={pageSize}><option value="8">8 rows</option><option value="16">16 rows</option></select></label>
          <div className="merchant-filter-submit"><button className="merchant-outline-button" type="submit">Apply filters</button></div>
        </form>
      </Card>

      <div className={selected ? 'merchant-payment-layout' : ''}>
        <Card className="merchant-panel merchant-table-panel">
          {data.payments.length ? <>
            <div className="merchant-table-wrap merchant-table-scroll"><table className="merchant-table merchant-payments-table">
              <thead><tr><th>Payment ID</th><th>Reference</th><th>Amount</th><th>Currency</th><th>Status</th><th>Customer wallet</th><th>Created</th><th>Expires</th></tr></thead>
              <tbody>{data.payments.map((payment) => <tr key={payment.id}>
                <td data-label="Payment ID" className="merchant-payment-id"><Link className="merchant-id-link" href={`/merchantdashboard/payments?${query.toString()}&paymentId=${encodeURIComponent(payment.id)}`}>{payment.id}</Link></td>
                <td data-label="Reference">{payment.reference}</td><td data-label="Amount">{payment.amount.toLocaleString()}</td><td data-label="Currency">{payment.currency}</td><td data-label="Status"><StatusPill status={payment.status} /></td><td data-label="Customer wallet" className="merchant-customer-wallet"><CopyField value={payment.customerWallet} label="customer wallet" /></td><td data-label="Created">{payment.createdAt}</td><td data-label="Expires">{payment.expiresAt}</td>
              </tr>)}</tbody>
            </table></div>
            <div className="merchant-pagination"><span>{data.resultCount} sample payments · page {data.page} of {data.pageCount}</span><div className="merchant-pagination-links"><a className="merchant-outline-button" aria-disabled={data.page <= 1} href={`/merchantdashboard/payments?${query.toString()}&page=${Math.max(1, data.page - 1)}`}><ArrowLeft aria-hidden="true" /> Previous</a><a className="merchant-outline-button" aria-disabled={data.page >= data.pageCount} href={`/merchantdashboard/payments?${query.toString()}&page=${Math.min(data.pageCount, data.page + 1)}`}>Next <ArrowRight aria-hidden="true" /></a></div></div>
          </> : <div className="merchant-empty-state"><div><h3>{data.hasFilters ? 'No matching payments' : 'No payments in this environment'}</h3><p>{data.isSample ? 'Try changing the filters, or use the payment guide to create a real test payment.' : 'Live payment activity will appear here after your first verified transaction.'}</p>{!data.hasFilters && <Link className="merchant-outline-button" href="/docs#payments">Read the payment guide</Link>}</div></div>}
        </Card>

        {selected && <aside className="merchant-panel merchant-payment-drawer" aria-label={`Payment details for ${selected.id}`}>
          <div className="merchant-drawer-header"><div><h2>Payment details</h2><p>{selected.id}</p></div><Link className="merchant-drawer-close" href={`/merchantdashboard/payments?${query.toString()}`} aria-label="Close payment details"><X aria-hidden="true" /></Link></div>
          <dl className="merchant-detail-list"><div><dt>Reference</dt><dd>{selected.reference}</dd></div><div><dt>Amount</dt><dd>{selected.amount} {selected.currency} · ${selected.usdValue.toFixed(2)}</dd></div><div><dt>Status</dt><dd><StatusPill status={selected.status} /></dd></div><div><dt>Customer wallet</dt><dd><CopyField value={selected.customerWallet} label="customer wallet" /></dd></div><div><dt>Signature</dt><dd>{selected.signature}</dd></div></dl>
          <h3 className="merchant-subsection-title">Timeline</h3><ol className="merchant-timeline"><li>Payment created <span>{selected.createdAt}</span></li><li>Signature received <span>Sample event</span></li><li>On-chain verification <span>{selected.status === 'paid' ? 'Verified' : 'Sample status'}</span></li><li>Webhook delivery <span>Demo only</span></li></ol>
          <h3 className="merchant-subsection-title">Transaction</h3><p className="merchant-detail-note">Example signature only. It does not identify a real on-chain payment.</p><a className="merchant-text-link" href={signatureUrl} target="_blank" rel="noreferrer">Open explorer <ExternalLink aria-hidden="true" /></a>
          <h3 className="merchant-subsection-title">Metadata</h3><CodeBlock code={JSON.stringify(selected.metadata, null, 2)} language="json" label="payment.metadata" />
          {(selected.status === 'mismatch' || selected.status === 'paid_late') && <div className="merchant-payment-actions"><button type="button" className="merchant-action-button" disabled aria-describedby="payment-action-note">Accept</button><button type="button" className="merchant-action-button" disabled aria-describedby="payment-action-note">Refund</button></div>}
          <p id="payment-action-note" className="merchant-demo-caption">This is synthetic sample data. No payment action is executed from this drawer.</p>
        </aside>}
      </div>
    </div>
  )
}
