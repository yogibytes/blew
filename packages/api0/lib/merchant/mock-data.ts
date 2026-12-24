export type MerchantMode = 'TEST' | 'LIVE'
export type PaymentStatus = 'paid' | 'processing' | 'expired' | 'mismatch' | 'paid_late' | 'refunded'

export type DemoPayment = {
  id: string
  reference: string
  amount: number
  currency: 'SOL' | 'USDC'
  usdValue: number
  status: PaymentStatus
  customerWallet: string
  createdAt: string
  expiresAt: string
  daysAgo: number
  signature: string
  metadata: Record<string, string>
}

export const paymentStatuses: PaymentStatus[] = ['paid', 'processing', 'expired', 'mismatch', 'paid_late', 'refunded']

export const demoPayments: DemoPayment[] = [
  { id: 'pay_demo_8H2K', reference: 'ORD-2048', amount: 1.25, currency: 'SOL', usdValue: 247.5, status: 'paid', customerWallet: 'demo-wallet-7q4x', createdAt: 'Today, 10:42', expiresAt: 'Today, 10:57', daysAgo: 0, signature: 'demo-signature-8H2K', metadata: { orderId: 'ORD-2048', source: 'sample-checkout' } },
  { id: 'pay_demo_7F1Q', reference: 'SUB-1142', amount: 128.4, currency: 'USDC', usdValue: 128.4, status: 'paid', customerWallet: 'demo-wallet-3m9p', createdAt: 'Today, 09:18', expiresAt: 'Today, 09:33', daysAgo: 0, signature: 'demo-signature-7F1Q', metadata: { orderId: 'SUB-1142', source: 'sample-checkout' } },
  { id: 'pay_demo_6D9M', reference: 'ORD-2047', amount: 0.84, currency: 'SOL', usdValue: 166.32, status: 'processing', customerWallet: 'demo-wallet-5r2c', createdAt: 'Today, 08:51', expiresAt: 'Today, 09:06', daysAgo: 0, signature: 'demo-signature-6D9M', metadata: { orderId: 'ORD-2047', source: 'sample-checkout' } },
  { id: 'pay_demo_5K3A', reference: 'ORD-2046', amount: 84, currency: 'USDC', usdValue: 84, status: 'mismatch', customerWallet: 'demo-wallet-1v8d', createdAt: 'Yesterday, 17:24', expiresAt: 'Yesterday, 17:39', daysAgo: 1, signature: 'demo-signature-5K3A', metadata: { orderId: 'ORD-2046', source: 'sample-checkout' } },
  { id: 'pay_demo_4P7T', reference: 'ORD-2045', amount: 0.52, currency: 'SOL', usdValue: 103.0, status: 'paid_late', customerWallet: 'demo-wallet-9w6k', createdAt: 'Yesterday, 15:06', expiresAt: 'Yesterday, 15:21', daysAgo: 1, signature: 'demo-signature-4P7T', metadata: { orderId: 'ORD-2045', source: 'sample-checkout' } },
  { id: 'pay_demo_3C8B', reference: 'SUB-1141', amount: 54.25, currency: 'USDC', usdValue: 54.25, status: 'expired', customerWallet: 'demo-wallet-2c7m', createdAt: 'Yesterday, 12:15', expiresAt: 'Yesterday, 12:30', daysAgo: 1, signature: 'demo-signature-3C8B', metadata: { orderId: 'SUB-1141', source: 'sample-checkout' } },
  { id: 'pay_demo_2N4R', reference: 'ORD-2044', amount: 0.31, currency: 'SOL', usdValue: 61.38, status: 'refunded', customerWallet: 'demo-wallet-4h1s', createdAt: 'Mon, 16:42', expiresAt: 'Mon, 16:57', daysAgo: 2, signature: 'demo-signature-2N4R', metadata: { orderId: 'ORD-2044', source: 'sample-checkout' } },
  { id: 'pay_demo_1W6E', reference: 'ORD-2043', amount: 212.5, currency: 'USDC', usdValue: 212.5, status: 'paid', customerWallet: 'demo-wallet-8k3q', createdAt: 'Mon, 11:09', expiresAt: 'Mon, 11:24', daysAgo: 27, signature: 'demo-signature-1W6E', metadata: { orderId: 'ORD-2043', source: 'sample-checkout' } },
]

export const overviewStats = [
  { id: 'volume', label: 'Volume · 30 days', value: '$18,420.80', delta: '+12.8%', values: [8, 10, 9, 14, 12, 17, 15, 22, 19, 24, 23, 30] },
  { id: 'successful', label: 'Successful payments', value: '184', delta: '+8.2%', values: [7, 8, 7, 11, 10, 13, 12, 16, 15, 17, 18, 21] },
  { id: 'conversion', label: 'Conversion rate', value: '72.4%', delta: '+2.1%', values: [12, 14, 13, 17, 16, 18, 17, 21, 20, 22, 23, 25] },
  { id: 'average', label: 'Average payment', value: '$100.11', delta: '+4.6%', values: [9, 12, 11, 10, 14, 13, 16, 15, 18, 16, 19, 21] },
] as const

export const volumeSeries = [
  { label: 'Jun 01', sol: 520, usdc: 860 }, { label: 'Jun 08', sol: 680, usdc: 1120 },
  { label: 'Jun 15', sol: 610, usdc: 1040 }, { label: 'Jun 22', sol: 820, usdc: 1230 },
  { label: 'Jun 29', sol: 760, usdc: 1420 }, { label: 'Jul 06', sol: 980, usdc: 1530 },
  { label: 'Jul 13', sol: 870, usdc: 1380 }, { label: 'Jul 20', sol: 1140, usdc: 1680 },
  { label: 'Jul 27', sol: 1020, usdc: 1740 }, { label: 'Aug 03', sol: 1270, usdc: 1920 },
  { label: 'Aug 10', sol: 1160, usdc: 1780 }, { label: 'Aug 17', sol: 1410, usdc: 2080 },
  { label: 'Aug 24', sol: 1540, usdc: 2240 },
]

export const statusSummary = [
  { status: 'paid' as const, label: 'Paid', value: 184 },
  { status: 'processing' as const, label: 'Processing', value: 12 },
  { status: 'expired' as const, label: 'Expired', value: 34 },
  { status: 'mismatch' as const, label: 'Mismatch', value: 4 },
  { status: 'paid_late' as const, label: 'Paid late', value: 3 },
  { status: 'refunded' as const, label: 'Refunded', value: 2 },
]

export const webhookDeliveries = [
  { id: 'evt_demo_9P2B', type: 'payment.paid', payment: 'pay_demo_8H2K', statusCode: 200, attempts: 1, nextRetry: '—', time: 'Today, 10:42', status: 'delivered' as const },
  { id: 'evt_demo_8L5C', type: 'payment.mismatch', payment: 'pay_demo_5K3A', statusCode: 503, attempts: 3, nextRetry: 'In 4 min', time: 'Today, 10:19', status: 'retrying' as const },
  { id: 'evt_demo_7A1N', type: 'payment.paid_late', payment: 'pay_demo_4P7T', statusCode: 200, attempts: 1, nextRetry: '—', time: 'Yesterday, 15:07', status: 'delivered' as const },
  { id: 'evt_demo_6R4D', type: 'payment.expired', payment: 'pay_demo_3C8B', statusCode: 500, attempts: 8, nextRetry: '—', time: 'Yesterday, 12:31', status: 'failed' as const },
  { id: 'evt_demo_5M8F', type: 'payment.paid', payment: 'pay_demo_7F1Q', statusCode: 200, attempts: 1, nextRetry: '—', time: 'Yesterday, 09:18', status: 'delivered' as const },
]

export const webhookSeries = [
  { label: 'Jun 01', succeeded: 17, failed: 1 }, { label: 'Jun 08', succeeded: 21, failed: 2 },
  { label: 'Jun 15', succeeded: 18, failed: 3 }, { label: 'Jun 22', succeeded: 25, failed: 1 },
  { label: 'Jun 29', succeeded: 29, failed: 2 }, { label: 'Jul 06', succeeded: 27, failed: 1 },
  { label: 'Jul 13', succeeded: 32, failed: 4 }, { label: 'Jul 20', succeeded: 35, failed: 2 },
]
