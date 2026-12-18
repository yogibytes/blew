import { db } from '../../../../../lib/db'
import { hashPassword, generateSessionToken } from '../../../../../lib/auth/crypto'
import { createSession, setSessionCookie } from '../../../../../lib/auth/session'
import { activateOtp, issueOtp } from '../../../../../lib/auth/otp'
import { consumeRateLimits, getClientIp, getClientIpBucket } from '../../../../../lib/auth/rate-limit'
import { verifyTurnstile } from '../../../../../lib/auth/turnstile'
import { sendOtpEmail, sendRegistrationAttemptAlert } from '../../../../../lib/auth/mailer'
import { isDisposableEmail, normalizeEmail } from '../../../../../lib/auth/email-normalize'
import { registerStage1Schema } from '../../../../../lib/validations/auth.schema'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }
const REGISTRATION_RESPONSE = { status: 'verify_email' as const }

function json(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  return Response.json(body, { status, headers: { ...NO_STORE, ...headers } })
}

function error(code: string, message: string, status: number): Response {
  return json({ error: { code, message } }, status)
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

async function registrationResponse(): Promise<Response> {
  return json(REGISTRATION_RESPONSE)
}

async function issueDecoySession(): Promise<void> {
  await setSessionCookie(generateSessionToken())
}

function isUniqueEmailConflict(value: unknown): boolean {
  return typeof value === 'object' && value !== null && 'code' in value && value.code === 'P2002'
}

export async function POST(request: Request): Promise<Response> {
  if (!hasTrustedOrigin(request)) return error('ORIGIN_FORBIDDEN', 'Request could not be verified.', 403)

  const length = Number(request.headers.get('content-length') ?? 0)
  if (length > 16_384) return error('INVALID_REQUEST', 'Request is invalid.', 400)

  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return error('INVALID_REQUEST', 'Request is invalid.', 400)
  }
  const parsed = registerStage1Schema.safeParse(payload)
  if (!parsed.success) return error('INVALID_REQUEST', 'Request is invalid.', 400)

  const email = normalizeEmail(parsed.data.email)
  if (isDisposableEmail(email)) return error('INVALID_REQUEST', 'Request is invalid.', 400)

  const ip = getClientIp(request.headers)
  const ipBucket = getClientIpBucket(request.headers)
  if (!ip || !ipBucket) return error('REQUEST_FORBIDDEN', 'Request could not be verified.', 403)

  const limits = await consumeRateLimits([
    { name: 'registerIp', identifier: ipBucket },
    { name: 'registerEmail', identifier: email },
  ])
  if (!limits.allowed) {
    return error('RATE_LIMITED', 'Please wait before trying again.', 429)
  }

  if (!(await verifyTurnstile(parsed.data.turnstileToken, ip))) {
    return error('BOT_CHECK_FAILED', 'Request could not be verified.', 403)
  }

  try {
    const existing = await db.user.findUnique({ where: { email }, select: { id: true } })
    const passwordHash = await hashPassword(parsed.data.password)

    if (existing) {
      await sendRegistrationAttemptAlert(email).catch(() => undefined)
      await issueDecoySession()
      return registrationResponse()
    }

    let user
    try {
      user = await db.user.create({
        data: {
          email,
          passwordHash,
          country: parsed.data.country,
          onboardingStep: 'STAGE_1_COMPLETE',
        },
        select: { id: true },
      })
    } catch (cause) {
      if (!isUniqueEmailConflict(cause)) throw cause
      await sendRegistrationAttemptAlert(email).catch(() => undefined)
      await issueDecoySession()
      return registrationResponse()
    }

    const challenge = await issueOtp(user.id, 'REGISTER_VERIFY', new Date(), { deferActivation: true })
    await createSession(user.id, 'EMAIL_OTP', request.headers)
    try {
      await sendOtpEmail(email, challenge.code)
    } catch {
      console.error('[Registration OTP] Initial email delivery failed.')
      return registrationResponse()
    }
    await activateOtp(user.id, 'REGISTER_VERIFY', challenge.challengeId, challenge.createdAt)

    return registrationResponse()
  } catch {
    return error('REGISTRATION_UNAVAILABLE', 'Registration could not be completed. Try again later.', 500)
  }
}
