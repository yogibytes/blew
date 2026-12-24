import { db } from '../db'
import { decryptJson } from './crypto'

type MerchantPayoutRecord = {
  id: string
  userId: string
  payoutAccountDetails: string | null
  pendingPayoutDetails: string | null
  payoutChangeEffectiveAt: Date | null
}

export type PayoutDetails = {
  type: 'SOLANA_WALLET' | 'BANK'
  address?: string
  accountHolder?: string
  accountNumber?: string
  routingCode?: string
  verificationStatus?: 'VERIFIED' | 'PENDING_MANUAL'
  verifiedAt?: string
}

export async function getEffectivePayoutDetails(merchant: MerchantPayoutRecord, at = new Date()): Promise<PayoutDetails | null> {
  if (merchant.pendingPayoutDetails && merchant.payoutChangeEffectiveAt && merchant.payoutChangeEffectiveAt.getTime() <= at.getTime()) {
    const updated = await db.merchant.updateMany({
      where: { id: merchant.id, pendingPayoutDetails: merchant.pendingPayoutDetails, payoutChangeEffectiveAt: { lte: at } },
      data: { payoutAccountDetails: merchant.pendingPayoutDetails, pendingPayoutDetails: null, payoutChangeEffectiveAt: null },
    })
    if (updated.count === 1) return decryptJson<PayoutDetails>(merchant.pendingPayoutDetails)
    const latest = await db.merchant.findUnique({ where: { id: merchant.id }, select: { payoutAccountDetails: true } })
    return latest?.payoutAccountDetails ? decryptJson<PayoutDetails>(latest.payoutAccountDetails) : null
  }
  return merchant.payoutAccountDetails ? decryptJson<PayoutDetails>(merchant.payoutAccountDetails) : null
}

export function maskPayoutDetails(details: PayoutDetails | null): { type: string; maskedDisplay: string } | null {
  if (!details) return null
  if (details.type === 'SOLANA_WALLET') {
    const address = details.address ?? ''
    return { type: details.type, maskedDisplay: address.length > 10 ? `${address.slice(0, 4)}…${address.slice(-4)}` : 'Wallet' }
  }
  const account = details.accountNumber ?? ''
  return { type: details.type, maskedDisplay: `••••${account.slice(-4)}` }
}
