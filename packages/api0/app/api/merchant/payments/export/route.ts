import { getPaymentsData } from '@/lib/merchant/data'
import { AuthError, requireSession } from '@/lib/auth/session'
import { getClientIpBucket } from '@/lib/auth/rate-limit'
import { consumeMerchantRequestLimits } from '@/lib/merchant/request-limits'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function csvCell(value: string | number) {
  const escaped = String(value).replaceAll('"', '""')
  return `"${escaped}"`
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const status = url.searchParams.getAll('status')
  try {
    const validated = await requireSession({ requireOnboarded: true })
    if (!validated.merchant) return Response.json({ error: 'Authentication required.' }, { status: 403, headers: { 'Cache-Control': 'no-store' } })
    const ipBucket = getClientIpBucket(request.headers)
    if (!ipBucket) return Response.json({ error: 'Request could not be verified.' }, { status: 403, headers: { 'Cache-Control': 'no-store' } })
    const rate = await consumeMerchantRequestLimits({ sessionId: validated.session.id, ipBucket })
    if (!rate.allowed) return Response.json({ error: 'Please wait before trying again.' }, { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': String(rate.retryAfter) } })
    const data = await getPaymentsData({
      mode: url.searchParams.get('mode') ?? 'TEST',
      search: url.searchParams.get('search') ?? '',
      status,
      currency: url.searchParams.get('currency') ?? 'ALL',
      range: url.searchParams.get('range') ?? '30D',
      page: 1,
      pageSize: 16,
    })
    const header = ['Payment ID', 'Reference', 'Amount', 'Currency', 'Status', 'Customer wallet', 'Created', 'Expires']
    const rows = data.payments.map((payment) => [payment.id, payment.reference, payment.amount, payment.currency, payment.status, payment.customerWallet, payment.createdAt, payment.expiresAt])
    const body = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')
    return new Response(body, { status: 200, headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="blew-sample-payments.csv"', 'Cache-Control': 'no-store' } })
  } catch (cause) {
    if (cause instanceof AuthError) return Response.json({ error: 'Authentication required.' }, { status: cause.status, headers: { 'Cache-Control': 'no-store' } })
    return Response.json({ error: 'Export unavailable.' }, { status: 500, headers: { 'Cache-Control': 'no-store' } })
  }
}
