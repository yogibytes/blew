import { randomUUID } from 'node:crypto'
import { db } from '../../../../../lib/db'
import { requireSession, rotateSession } from '../../../../../lib/auth/session'
import { verifyOtp, OtpVerificationError } from '../../../../../lib/auth/otp'
import { consumeRateLimit, getClientIpBucket } from '../../../../../lib/auth/rate-limit'
import { verifyEmailSchema } from '../../../../../lib/validations/auth.schema'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }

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

export async function POST(request: Request): Promise<Response> {
  if (!hasTrustedOrigin(request)) return error('ORIGIN_FORBIDDEN', 'Request could not be verified.', 403)

  const ipBucket = getClientIpBucket(request.headers)
  if (!ipBucket) return error('REQUEST_FORBIDDEN', 'Request could not be verified.', 403)
  const limit = await consumeRateLimit('otpVerifyIp', ipBucket)
  if (!limit.allowed) {
    return error('RATE_LIMITED', 'Please wait before trying again.', 429, { 'Retry-After': String(limit.retryAfter) })
  }

  const length = Number(request.headers.get('content-length') ?? 0)
  if (length > 4_096) return error('INVALID_REQUEST', 'Request is invalid.', 400)

  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return error('INVALID_REQUEST', 'Request is invalid.', 400)
  }
  const parsed = verifyEmailSchema.safeParse(payload)
  if (!parsed.success) return error('INVALID_REQUEST', 'Request is invalid.', 400)

  let validated: Awaited<ReturnType<typeof requireSession>>
  try {
    validated = await requireSession({ allowRestricted: true })
  } catch {
    return error('AUTHENTICATION_REQUIRED', 'A valid registration session is required.', 401)
  }

  if (validated.user.emailVerifiedAt) {
    return error('INVALID_OR_EXPIRED_CODE', 'Invalid or expired code.', 400)
  }

  try {
    const challenge = await db.otpChallenge.findFirst({
      where: { userId: validated.user.id, purpose: 'REGISTER_VERIFY', consumedAt: null },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    })

    let verification: Awaited<ReturnType<typeof verifyOtp>>
    try {
      verification = await verifyOtp(challenge?.id ?? randomUUID(), parsed.data.code)
    } catch (cause) {
      if (cause instanceof OtpVerificationError) {
        return error('INVALID_OR_EXPIRED_CODE', 'Invalid or expired code.', 400)
      }
      throw cause
    }

    if (verification.userId !== validated.user.id || verification.purpose !== 'REGISTER_VERIFY') {
      return error('INVALID_OR_EXPIRED_CODE', 'Invalid or expired code.', 400)
    }

    const updated = await db.user.updateMany({
      where: { id: validated.user.id, emailVerifiedAt: null },
      data: { emailVerifiedAt: new Date() },
    })
    if (updated.count !== 1) {
      return error('INVALID_OR_EXPIRED_CODE', 'Invalid or expired code.', 400)
    }

    await rotateSession(validated.session)
    return json({ onboardingStep: validated.user.onboardingStep })
  } catch {
    return error('VERIFICATION_UNAVAILABLE', 'Email verification could not be completed. Try again later.', 500)
  }
}
