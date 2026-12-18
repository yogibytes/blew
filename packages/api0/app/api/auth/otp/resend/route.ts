import { randomUUID } from 'node:crypto'
import { cookies } from 'next/headers'
import { db } from '../../../../../lib/db'
import { verifyTicket } from '../../../../../lib/auth/crypto'
import { requireSession } from '../../../../../lib/auth/session'
import { activateOtp, issueOtp, OtpCooldownError } from '../../../../../lib/auth/otp'
import { consumeRateLimits, getClientIp } from '../../../../../lib/auth/rate-limit'
import { verifyTurnstile } from '../../../../../lib/auth/turnstile'
import { sendOtpEmail } from '../../../../../lib/auth/mailer'
import { otpResendSchema } from '../../../../../lib/validations/auth.schema'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }
const LOGIN_CHALLENGE_COOKIE = 'blew_login_challenge'
const GENERIC_RESEND_RESPONSE = { cooldownSeconds: 60 }
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

class OtpEmailDeliveryError extends Error {
  constructor() {
    super('OTP email delivery failed.')
    this.name = 'OtpEmailDeliveryError'
  }
}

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

async function resendForUser(user: { id: string; email: string; emailVerifiedAt: Date | null }, purpose: 'LOGIN' | 'REGISTER_VERIFY'): Promise<void> {
  if (purpose === 'REGISTER_VERIFY' && user.emailVerifiedAt) return
  if (purpose === 'LOGIN' && !user.emailVerifiedAt) return
  const challenge = await issueOtp(user.id, purpose, new Date(), { deferActivation: purpose === 'REGISTER_VERIFY' })
  try {
    await sendOtpEmail(user.email, challenge.code)
  } catch {
    throw new OtpEmailDeliveryError()
  }
  if (purpose === 'REGISTER_VERIFY') {
    await activateOtp(user.id, purpose, challenge.challengeId, challenge.createdAt)
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!hasTrustedOrigin(request)) return error('ORIGIN_FORBIDDEN', 'Request could not be verified.', 403)

  const length = Number(request.headers.get('content-length') ?? 0)
  if (length > 4_096) return error('INVALID_REQUEST', 'Request is invalid.', 400)
  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return error('INVALID_REQUEST', 'Request is invalid.', 400)
  }
  const parsed = otpResendSchema.safeParse(payload)
  if (!parsed.success || parsed.data.purpose === 'STEP_UP_ACTION') {
    return error('INVALID_REQUEST', 'Request is invalid.', 400)
  }

  if (parsed.data.turnstileToken) {
    const ip = getClientIp(request.headers)
    if (!(await verifyTurnstile(parsed.data.turnstileToken, ip))) {
      return error('BOT_CHECK_FAILED', 'Request could not be verified.', 403)
    }
  }

  try {
    let user: { id: string; email: string; emailVerifiedAt: Date | null } | null = null
    let rateId: string

    if (parsed.data.purpose === 'REGISTER_VERIFY') {
      const validated = await requireSession({ allowRestricted: true })
      user = {
        id: validated.user.id,
        email: validated.user.email,
        emailVerifiedAt: validated.user.emailVerifiedAt,
      }
      rateId = user.email
    } else {
      const jar = await cookies()
      const ticket = jar.get(LOGIN_CHALLENGE_COOKIE)?.value ?? ''
      const challenge = ticket ? verifyTicket<{ userId?: unknown; purpose?: unknown }>(ticket) : null
      const candidateId = challenge?.purpose === 'LOGIN' && typeof challenge.userId === 'string' && UUID_PATTERN.test(challenge.userId)
        ? challenge.userId
        : randomUUID()
      user = await db.user.findUnique({
        where: { id: candidateId },
        select: { id: true, email: true, emailVerifiedAt: true },
      })
      rateId = user?.email ?? `unknown:${candidateId}`
    }

    const limits = await consumeRateLimits([
      { name: 'otpResendEmailPerMinute', identifier: rateId },
      { name: 'otpResendEmailPerHour', identifier: rateId },
    ])
    if (!limits.allowed) {
      if (parsed.data.purpose === 'REGISTER_VERIFY') {
        return error('RATE_LIMITED', 'Please wait before requesting another code.', 429, {
          'Retry-After': String(limits.retryAfter),
        })
      }
      return json(GENERIC_RESEND_RESPONSE)
    }

    if (user) {
      try {
        await resendForUser(user, parsed.data.purpose)
      } catch (cause) {
        if (parsed.data.purpose === 'REGISTER_VERIFY') {
          if (cause instanceof OtpCooldownError) {
            return error('RATE_LIMITED', 'Please wait before requesting another code.', 429, {
              'Retry-After': String(cause.retryAfter),
            })
          }
          if (cause instanceof OtpEmailDeliveryError) {
            console.error('[Registration OTP] Resend email delivery failed.')
            return error('EMAIL_DELIVERY_UNAVAILABLE', 'A new code could not be sent. Please try again later.', 503, {
              'Retry-After': '60',
            })
          }
          console.error('[Registration OTP] Resend activation failed.')
          return error('OTP_RESEND_UNAVAILABLE', 'A new code could not be activated. Please try again later.', 503, {
            'Retry-After': '60',
          })
        }
      }
    }
    return json(GENERIC_RESEND_RESPONSE)
  } catch {
    // Return the same response for valid and decoy login challenges.
    return json(GENERIC_RESEND_RESPONSE)
  }
}
