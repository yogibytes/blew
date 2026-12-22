import type { PaymentStatus } from '@/lib/merchant/mock-data'

const labels: Record<PaymentStatus, string> = {
  paid: 'Paid',
  processing: 'Processing',
  expired: 'Expired',
  mismatch: 'Mismatch',
  paid_late: 'Paid late',
  refunded: 'Refunded',
}

export function StatusPill({ status }: { status: PaymentStatus }) {
  return <span className={`merchant-status-pill status-${status}`}>{labels[status]}</span>
}
