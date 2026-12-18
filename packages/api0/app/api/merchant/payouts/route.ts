import { createPublicKey, verify as verifySignature } from 'node:crypto'
import { db } from '../../../../lib/db'
import { decryptJson, encryptJson } from '../../../../lib/auth/crypto'
import { AuthError, assertFreshStepUp, requireSession } from '../../../../lib/auth/session'
import { consumeRateLimit } from '../../../../lib/auth/rate-limit'
import { sendPayoutChangeAlert } from '../../../../lib/auth/mailer'
import { payoutChangeSchema } from '../../../../lib/validations/kyc.schema'
import { getEffectivePayoutDetails, maskPayoutDetails, type PayoutDetails } from '../../../../lib/auth/payout'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'no-store' }
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex')
const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
function json(body: unknown, status = 200, headers: HeadersInit = {}): Response { return Response.json(body, { status, headers: { ...NO_STORE, ...headers } }) }
function error(code: string, message: string, status: number, headers: HeadersInit = {}): Response { return json({ error: { code, message } }, status, headers) }
function trustedOrigin(request: Request): boolean {
  const origin = request.headers.get('origin')
  const appUrl = process.env.APP_URL
  if (!origin || !appUrl) return false
  try { return new URL(origin).origin === origin && new URL(appUrl).origin === origin } catch { return false }
}
function decodeBase58(value: string): Buffer | null {
  if (!/^[1-9A-HJ-NP-Za-km-z]+$/.test(value)) return null
  let number = BigInt(0)
  for (const char of value) number = number * BigInt(58) + BigInt(BASE58.indexOf(char))
  const bytes: number[] = []
  while (number > BigInt(0)) { bytes.push(Number(number & BigInt(255))); number >>= BigInt(8) }
  bytes.reverse()
  return Buffer.from([...Array(value.match(/^1*/)?.[0].length ?? 0).fill(0), ...bytes])
}
function validWalletProof(input: Extract<ReturnType<typeof payoutChangeSchema.parse>, { payoutType: 'SOLANA_WALLET' }>, userId: string): boolean {
  const match = /^Blew payout wallet verification\nAccount: ([0-9a-f-]{36})\nWallet: ([1-9A-HJ-NP-Za-km-z]{32,44})\nIssued: (.+)$/.exec(input.proof.message)
  if (!match || match[1] !== userId || match[2] !== input.address) return false
  const issuedAt = new Date(match[3])
  if (!Number.isFinite(issuedAt.getTime()) || issuedAt.toISOString() !== match[3] || issuedAt.getTime() > Date.now() || Date.now() - issuedAt.getTime() > 600_000) return false
  const publicBytes = decodeBase58(input.address)
  const signatureBytes = decodeBase58(input.proof.signature)
  if (publicBytes?.length !== 32 || signatureBytes?.length !== 64) return false
  try {
    const publicKey = createPublicKey({ key: Buffer.concat([ED25519_SPKI_PREFIX, publicBytes]), format: 'der', type: 'spki' })
    return verifySignature(null, Buffer.from(input.proof.message, 'utf8'), publicKey, signatureBytes)
  } catch { return false }
}
function encodeDetails(input: ReturnType<typeof payoutChangeSchema.parse>, verifiedAt: Date): PayoutDetails {
  return input.payoutType === 'SOLANA_WALLET'
    ? { type: 'SOLANA_WALLET', address: input.address, verificationStatus: 'VERIFIED', verifiedAt: verifiedAt.toISOString() }
    : { type: 'BANK', accountHolder: input.accountHolder, accountNumber: input.accountNumber, routingCode: input.routingCode, verificationStatus: 'PENDING_MANUAL' }
}

export async function GET(): Promise<Response> {
  try {
    const validated = await requireSession({ requireOnboarded: true })
    if (!validated.merchant) return error('ONBOARDING_REQUIRED', 'A verified merchant session is required.', 403)
    const merchant = await db.merchant.findUnique({ where: { id: validated.merchant.id } })
    if (!merchant) return error('ONBOARDING_REQUIRED', 'A verified merchant session is required.', 403)
    const effective = await getEffectivePayoutDetails(merchant)
    const pendingDetails = merchant.pendingPayoutDetails ? decryptJson<PayoutDetails>(merchant.pendingPayoutDetails) : null
    const pendingView = pendingDetails && merchant.payoutChangeEffectiveAt
      ? { ...maskPayoutDetails(pendingDetails), effectiveAt: merchant.payoutChangeEffectiveAt }
      : null
    return json({ current: maskPayoutDetails(effective), pending: pendingView })
  } catch (cause) {
    if (cause instanceof AuthError) return error(cause.code, 'A verified merchant session is required.', cause.status)
    return error('PAYOUTS_UNAVAILABLE', 'Payout details could not be loaded.', 500)
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!trustedOrigin(request)) return error('ORIGIN_FORBIDDEN', 'Request could not be verified.', 403)
  if (Number(request.headers.get('content-length') ?? 0) > 12_288) return error('INVALID_REQUEST', 'Request is invalid.', 400)
  let payload: unknown
  try { payload = await request.json() } catch { return error('INVALID_REQUEST', 'Request is invalid.', 400) }
  const parsed = payoutChangeSchema.safeParse(payload)
  if (!parsed.success) return error('INVALID_REQUEST', 'Request is invalid.', 400)
  try {
    const validated = await requireSession({ requireOnboarded: true })
    assertFreshStepUp(validated.session)
    if (!validated.merchant) return error('ONBOARDING_REQUIRED', 'A verified merchant session is required.', 403)
    const rate = await consumeRateLimit('stepUpUser', validated.user.id)
    if (!rate.allowed) return error('RATE_LIMITED', 'Please wait before trying again.', 429, { 'Retry-After': String(rate.retryAfter) })
    if (parsed.data.payoutType === 'SOLANA_WALLET' && !validWalletProof(parsed.data, validated.user.id)) return error('PAYOUT_PROOF_INVALID', 'Payout ownership could not be verified.', 400)
    const now = new Date()
    const effectiveAt = new Date(now.getTime() + 24 * 60 * 60 * 1000)
    const display = maskPayoutDetails(encodeDetails(parsed.data, now))?.maskedDisplay ?? 'Payout account'
    await db.merchant.update({ where: { id: validated.merchant.id }, data: { pendingPayoutDetails: encryptJson(encodeDetails(parsed.data, now)), payoutChangeEffectiveAt: effectiveAt } })
    await sendPayoutChangeAlert({ to: validated.user.email, effectiveAt, maskedDisplay: display }).catch(() => undefined)
    return json({ pending: true, effectiveAt })
  } catch (cause) {
    if (cause instanceof AuthError) return error(cause.code, cause.code === 'STEP_UP_REQUIRED' ? 'Verify your identity before continuing.' : 'A verified merchant session is required.', cause.status)
    return error('PAYOUTS_UNAVAILABLE', 'Payout details could not be updated.', 500)
  }
}
