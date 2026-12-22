import { db } from '@/lib/db'
import { AuthError, requireSession } from '@/lib/auth/session'
import { decryptJson } from '@/lib/auth/crypto'
import { getEffectivePayoutDetails, maskPayoutDetails, type PayoutDetails } from '@/lib/auth/payout'
import {
  demoPayments,
  overviewStats,
  paymentStatuses,
  statusSummary,
  volumeSeries,
  webhookDeliveries,
  webhookSeries,
  type DemoPayment,
  type MerchantMode,
  type PaymentStatus,
} from './mock-data'

const EMPTY_STATS = overviewStats.map((stat) => ({ ...stat, value: stat.id === 'volume' || stat.id === 'average' ? '$0.00' : stat.id === 'conversion' ? '0%' : '0', delta: '—' }))
const STATUS_SET = new Set<string>(paymentStatuses)

function resolveMode(candidate: unknown, verified: boolean): MerchantMode {
  if (candidate !== 'LIVE' && candidate !== 'TEST') return 'TEST'
  if (candidate === 'LIVE' && !verified) return 'TEST'
  return candidate
}

async function requireMerchant() {
  const validated = await requireSession({ requireOnboarded: true, refreshCookie: false })
  if (!validated.merchant) throw new AuthError('ONBOARDING_REQUIRED', 403)
  return validated
}

export async function getOverviewData(requestedMode: unknown) {
  const validated = await requireMerchant()
  const verified = validated.merchant!.kycStatus === 'VERIFIED'
  const mode = resolveMode(requestedMode, verified)
  const sample = mode === 'TEST'
  const payments = sample ? demoPayments : []
  return {
    mode,
    verified,
    verificationStatus: validated.merchant!.kycStatus,
    businessName: validated.merchant!.businessName ?? 'Merchant workspace',
    stats: sample ? overviewStats : EMPTY_STATS,
    volumeSeries: sample ? volumeSeries : [],
    statusSummary: sample ? statusSummary : [],
    payments: payments.slice(0, 8),
    attention: payments.filter((payment) => payment.status === 'mismatch' || payment.status === 'paid_late'),
    webhookHealth: sample ? { successRate: '98.4%', failedLastDay: 2, totalLastDay: 126 } : { successRate: '—', failedLastDay: 0, totalLastDay: 0 },
    isSample: sample,
  }
}

export async function getPaymentsData(input: {
  mode?: unknown
  search?: unknown
  status?: unknown
  currency?: unknown
  range?: unknown
  page?: unknown
  pageSize?: unknown
  paymentId?: unknown
}) {
  const validated = await requireMerchant()
  const verified = validated.merchant!.kycStatus === 'VERIFIED'
  const mode = resolveMode(input.mode, verified)
  const samplePayments = mode === 'TEST' ? demoPayments : []
  const search = typeof input.search === 'string' ? input.search.trim().slice(0, 80).toLowerCase() : ''
  const statuses = (Array.isArray(input.status) ? input.status : typeof input.status === 'string' ? [input.status] : [])
    .filter((value): value is PaymentStatus => typeof value === 'string' && STATUS_SET.has(value))
  const currency = input.currency === 'SOL' || input.currency === 'USDC' ? input.currency : 'ALL'
  const range = input.range === '7D' || input.range === '30D' || input.range === '90D' ? input.range : '30D'
  const maxAgeDays = range === '7D' ? 7 : range === '30D' ? 30 : 90
  const filtered = samplePayments.filter((payment) => {
    const matchesSearch = !search || payment.id.toLowerCase().includes(search) || payment.reference.toLowerCase().includes(search)
    const matchesStatus = statuses.length === 0 || statuses.includes(payment.status)
    const matchesCurrency = currency === 'ALL' || payment.currency === currency
    const matchesRange = payment.daysAgo <= maxAgeDays
    return matchesSearch && matchesStatus && matchesCurrency && matchesRange
  })
  const requestedPageSize = Number(input.pageSize)
  const pageSize = requestedPageSize === 16 ? 16 : 8
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const requestedPage = Number(input.page)
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, pageCount) : 1
  const paymentId = typeof input.paymentId === 'string' ? input.paymentId.slice(0, 40) : ''
  const selectedPayment = paymentId ? samplePayments.find((payment) => payment.id === paymentId) ?? null : null
  return {
    mode,
    isSample: mode === 'TEST',
    payments: filtered.slice((page - 1) * pageSize, page * pageSize),
    selectedPayment,
    page,
    pageSize,
    pageCount,
    resultCount: filtered.length,
    hasFilters: Boolean(search || statuses.length || currency !== 'ALL' || range !== '30D'),
  }
}

export async function getApiKeysData() {
  const validated = await requireMerchant()
  const verified = validated.merchant!.kycStatus === 'VERIFIED'
  const environments = verified ? ['TEST', 'LIVE'] as const : ['TEST'] as const
  const keys = await db.apiKey.findMany({
    where: { merchantId: validated.merchant!.id, environment: { in: [...environments] } },
    orderBy: { createdAt: 'desc' },
    select: { id: true, name: true, prefix: true, environment: true, scopes: true, lastUsedAt: true, revokedAt: true, createdAt: true },
  })
  return {
    verified,
    keys,
    testKeys: keys.filter((key) => key.environment === 'TEST'),
    liveKeys: verified ? keys.filter((key) => key.environment === 'LIVE') : [],
  }
}

export async function getWebhooksData(requestedMode: unknown) {
  const validated = await requireMerchant()
  const verified = validated.merchant!.kycStatus === 'VERIFIED'
  const mode = resolveMode(requestedMode, verified)
  return {
    mode,
    isSample: mode === 'TEST',
    deliveries: mode === 'TEST' ? webhookDeliveries : [],
    series: mode === 'TEST' ? webhookSeries : [],
    health: mode === 'TEST' ? { delivered: 98.4, failed: 2, retrying: 1 } : { delivered: 0, failed: 0, retrying: 0 },
  }
}

export async function getMerchantSettingsData() {
  const validated = await requireMerchant()
  const merchant = validated.merchant!
  const currentPayout = maskPayoutDetails(await getEffectivePayoutDetails(merchant))
  let pendingPayout: { type: string; maskedDisplay: string; effectiveAt: string | null } | null = null
  if (merchant.pendingPayoutDetails && merchant.payoutChangeEffectiveAt && merchant.payoutChangeEffectiveAt.getTime() > Date.now()) {
    const pending = decryptJson<PayoutDetails>(merchant.pendingPayoutDetails)
    const masked = maskPayoutDetails(pending)
    pendingPayout = masked ? { ...masked, effectiveAt: merchant.payoutChangeEffectiveAt.toISOString() } : null
  }
  return {
    profile: {
      email: validated.user.email,
      country: validated.user.country,
      fullName: merchant.fullName,
      businessName: merchant.businessName,
      businessCategory: merchant.businessCategory,
      verificationStatus: merchant.kycStatus,
      onboardingStep: validated.user.onboardingStep,
    },
    userId: validated.user.id,
    payout: currentPayout,
    pendingPayout,
  }
}

export type { DemoPayment }
