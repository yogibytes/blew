import { createPublicKey, verify as verifySignature } from 'node:crypto'
import { db } from '../../../../../../lib/db'
import { encryptJson } from '../../../../../../lib/auth/crypto'
import { AuthError, requireSession } from '../../../../../../lib/auth/session'
import { consumeRateLimit } from '../../../../../../lib/auth/rate-limit'
import { bankingKycSchema } from '../../../../../../lib/validations/kyc.schema'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex')
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

type WalletPayoutInput = Extract<ReturnType<typeof bankingKycSchema.parse>, { payoutType: 'SOLANA_WALLET' }>

function json(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  return Response.json(body, { status, headers: { ...NO_STORE, ...headers } })
}

function error(code: string, message: string, status: number, headers: HeadersInit = {}): Response {
  return json({ error: { code, message } }, status, headers)
}

function hasTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get('origin')
  const appUrl = process.env.APP_URL
  if (!origin || !appUrl) return false
  try {
    const parsedOrigin = new URL(origin)
    return parsedOrigin.origin === origin && parsedOrigin.origin === new URL(appUrl).origin
  } catch {
    return false
  }
}

function progress(step: string): number {
  return ({ STAGE_1_COMPLETE: 0, KYC_PERSONAL: 1, KYC_BUSINESS: 2, KYC_BANKING: 3, COMPLETED: 4 } as Record<string, number>)[step] ?? -1
}

function isTransientDatabaseConnectionError(cause: unknown): boolean {
  if (typeof cause !== 'object' || cause === null) return false
  const error = cause as { code?: unknown; message?: unknown }
  if (typeof error.code === 'string' && ['P1001', 'P1002', 'P1017', 'P2024'].includes(error.code)) return true
  return typeof error.message === 'string'
    && /kind:\s*Closed|connection.{0,80}(?:closed|lost|timed? out)|server.{0,40}closed the connection|can't reach database server/i.test(error.message)
}

async function withDatabaseConnectionRetry<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation()
  } catch (cause) {
    if (!isTransientDatabaseConnectionError(cause)) throw cause
    await new Promise((resolve) => setTimeout(resolve, 1_000))
    return operation()
  }
}

function decodeBase58(value: string): Buffer | null {
  if (!/^[1-9A-HJ-NP-Za-km-z]+$/.test(value)) return null
  let number = BigInt(0)
  for (const character of value) {
    const digit = BASE58_ALPHABET.indexOf(character)
    if (digit < 0) return null
    number = number * BigInt(58) + BigInt(digit)
  }
  const bytes: number[] = []
  while (number > BigInt(0)) {
    bytes.push(Number(number & BigInt(255)))
    number >>= BigInt(8)
  }
  bytes.reverse()
  const leadingZeroes = value.match(/^1*/)?.[0].length ?? 0
  return Buffer.from([...Array(leadingZeroes).fill(0), ...bytes])
}

function verifyWalletProof(input: WalletPayoutInput, userId: string, now = Date.now()): boolean {
  if (!input.proof) return false
  const match = /^Blew payout wallet verification\nAccount: ([0-9a-f-]{36})\nWallet: ([1-9A-HJ-NP-Za-km-z]{32,44})\nIssued: (.+)$/.exec(input.proof.message)
  if (!match || match[1] !== userId || match[2] !== input.address) return false

  const issuedAt = new Date(match[3])
  if (!Number.isFinite(issuedAt.getTime()) || issuedAt.toISOString() !== match[3]) return false
  if (issuedAt.getTime() > now || now - issuedAt.getTime() > 10 * 60 * 1_000) return false

  const publicKeyBytes = decodeBase58(input.address)
  const signatureBytes = decodeBase58(input.proof.signature)
  if (publicKeyBytes?.length !== 32 || signatureBytes?.length !== 64) return false

  try {
    const publicKey = createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, publicKeyBytes]),
      format: 'der',
      type: 'spki',
    })
    return verifySignature(null, Buffer.from(input.proof.message, 'utf8'), publicKey, signatureBytes)
  } catch {
    return false
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!hasTrustedOrigin(request)) return error('ORIGIN_FORBIDDEN', 'Request could not be verified.', 403)

  let validated: Awaited<ReturnType<typeof requireSession>>
  try {
    validated = await requireSession()
  } catch (cause) {
    if (cause instanceof AuthError) return error('AUTHENTICATION_REQUIRED', 'A verified registration session is required.', cause.status)
    return error('AUTHENTICATION_REQUIRED', 'A verified registration session is required.', 401)
  }

  if (validated.user.onboardedAt || validated.user.onboardingStep === 'COMPLETED') {
    return error('ONBOARDING_COMPLETE', 'Registration is already complete.', 409)
  }
  const limit = await consumeRateLimit('stepUpUser', validated.user.id)
  if (!limit.allowed) {
    return error('RATE_LIMITED', 'Please wait before trying again.', 429, { 'Retry-After': String(limit.retryAfter) })
  }

  const length = Number(request.headers.get('content-length') ?? 0)
  if (length > 12_288) return error('INVALID_REQUEST', 'Request is invalid.', 400)
  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return error('INVALID_REQUEST', 'Request is invalid.', 400)
  }
  const parsed = bankingKycSchema.safeParse(payload)
  if (!parsed.success) return error('INVALID_REQUEST', 'Request is invalid.', 400)

  if (parsed.data.payoutType === 'SOLANA_WALLET' && parsed.data.proof && !verifyWalletProof(parsed.data, validated.user.id)) {
    return error('PAYOUT_PROOF_INVALID', 'Payout ownership could not be verified.', 400)
  }
  const walletVerified = parsed.data.payoutType === 'SOLANA_WALLET' && parsed.data.proof !== undefined

  try {
    const onboardingStep = await withDatabaseConnectionRetry(() => db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${validated.user.id}::uuid FOR UPDATE`
      const user = await tx.user.findUnique({ where: { id: validated.user.id }, select: { emailVerifiedAt: true, onboardedAt: true, onboardingStep: true } })
      if (!user?.emailVerifiedAt || user.onboardedAt || progress(user.onboardingStep) < progress('KYC_BUSINESS') || user.onboardingStep === 'COMPLETED') {
        throw new Error('REGISTRATION_STATE_INVALID')
      }

      const merchant = await tx.merchant.findUnique({ where: { userId: validated.user.id } })
      if (!merchant?.fullName || !merchant.residentialAddress || !merchant.mobile || !merchant.businessName || !merchant.businessCategory || !merchant.workDescription) {
        throw new Error('REGISTRATION_STATE_INVALID')
      }

      const now = new Date()
      const payoutDetails = parsed.data.payoutType === 'SOLANA_WALLET'
        ? encryptJson({
            type: 'SOLANA_WALLET',
            address: parsed.data.address,
            verificationStatus: walletVerified ? 'VERIFIED' : 'PENDING_MANUAL',
            ...(walletVerified ? { verifiedAt: now.toISOString() } : {}),
          })
        : encryptJson({
            type: 'BANK',
            accountHolder: parsed.data.accountHolder,
            accountNumber: parsed.data.accountNumber,
            routingCode: parsed.data.routingCode,
            verificationStatus: 'PENDING_MANUAL',
          })
      const nextStep = progress(user.onboardingStep) >= progress('KYC_BANKING') ? user.onboardingStep : 'KYC_BANKING'

      await tx.merchant.update({
        where: { userId: validated.user.id },
        data: {
          payoutAccountDetails: payoutDetails,
          pendingPayoutDetails: null,
          payoutChangeEffectiveAt: null,
          kycStatus: walletVerified ? 'VERIFIED' : 'PENDING',
        },
      })
      await tx.user.update({ where: { id: validated.user.id }, data: { onboardingStep: nextStep } })
      return nextStep
    }))
    return json({ onboardingStep })
  } catch (cause) {
    if (cause instanceof Error && cause.message === 'REGISTRATION_STATE_INVALID') {
      return error('ONBOARDING_STEP_INVALID', 'Complete the previous registration steps first.', 409)
    }
    return error('REGISTRATION_UNAVAILABLE', 'Registration could not be updated. Try again later.', 500)
  }
}
