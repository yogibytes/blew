import { randomUUID } from 'node:crypto'
import { cookies } from 'next/headers'
import { db } from '../../../../../lib/db'
import { verifyTicket } from '../../../../../lib/auth/crypto'
import { verifyOtp, OtpVerificationError } from '../../../../../lib/auth/otp'
import { createSession } from '../../../../../lib/auth/session'
import { consumeRateLimit, getClientIpBucket } from '../../../../../lib/auth/rate-limit'
import { sendNewDeviceLoginAlert } from '../../../../../lib/auth/mailer'
import { loginVerifyOtpSchema } from '../../../../../lib/validations/auth.schema'
import { LOGIN_CHALLENGE_COOKIE } from '../credentials/route'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

type LoginTicket = { purpose?: unknown; userId?: unknown; challengeId?: unknown; decoy?: unknown }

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
  try { return new URL(origin).origin === origin && new URL(origin).origin === new URL(appUrl).origin } catch { return false }
}

export async function POST(request: Request): Promise<Response> {
  if (!hasTrustedOrigin(request)) return error('ORIGIN_FORBIDDEN', 'Request could not be verified.', 403)
  const ipBucket = getClientIpBucket(request.headers)
  if (!ipBucket) return error('REQUEST_FORBIDDEN', 'Request could not be verified.', 403)
  const limit = await consumeRateLimit('otpVerifyIp', ipBucket)
  if (!limit.allowed) return error('RATE_LIMITED', 'Please wait before trying again.', 429, { 'Retry-After': String(limit.retryAfter) })
  if (Number(request.headers.get('content-length') ?? 0) > 4_096) return error('INVALID_REQUEST', 'Request is invalid.', 400)

  let payload: unknown
  try { payload = await request.json() } catch { return error('INVALID_REQUEST', 'Request is invalid.', 400) }
  const parsed = loginVerifyOtpSchema.safeParse(payload)
  if (!parsed.success) return error('INVALID_REQUEST', 'Request is invalid.', 400)

  const jar = await cookies()
  const rawTicket = jar.get(LOGIN_CHALLENGE_COOKIE)?.value ?? ''
  let ticket: LoginTicket | null = null
  try { ticket = rawTicket ? verifyTicket<LoginTicket>(rawTicket) : null } catch { ticket = null }
  const validTicket = ticket?.purpose === 'LOGIN' && ticket.decoy !== true
    && typeof ticket.userId === 'string' && UUID_PATTERN.test(ticket.userId)
    && typeof ticket.challengeId === 'string' && UUID_PATTERN.test(ticket.challengeId)

  try {
    if (!validTicket) {
      try { await verifyOtp(typeof ticket?.challengeId === 'string' ? ticket.challengeId : randomUUID(), parsed.data.code) } catch { /* Decoy challenges intentionally fail identically. */ }
      return error('INVALID_OR_EXPIRED_CODE', 'Invalid or expired code.', 400)
    }

    const validLoginTicket = ticket as LoginTicket
    let verification: Awaited<ReturnType<typeof verifyOtp>>
    try {
      verification = await verifyOtp(validLoginTicket.challengeId as string, parsed.data.code)
    } catch (cause) {
      if (cause instanceof OtpVerificationError) return error('INVALID_OR_EXPIRED_CODE', 'Invalid or expired code.', 400)
      throw cause
    }
    if (verification.userId !== validLoginTicket.userId || verification.purpose !== 'LOGIN') {
      return error('INVALID_OR_EXPIRED_CODE', 'Invalid or expired code.', 400)
    }

    const user = await db.user.findUnique({
      where: { id: verification.userId },
      select: { id: true, email: true, emailVerifiedAt: true, onboardedAt: true, lockedUntil: true },
    })
    if (!user || (user.lockedUntil && user.lockedUntil.getTime() > Date.now())) {
      return error('INVALID_OR_EXPIRED_CODE', 'Invalid or expired code.', 400)
    }

    const session = await createSession(user.id, 'EMAIL_OTP', request.headers)
    const agent = request.headers.get('user-agent') ?? 'Unknown device'
    const ip = getClientIpBucket(request.headers) ?? 'Unknown IP'
    await sendNewDeviceLoginAlert({ to: user.email, userAgent: agent, ipAddress: ip }).catch(() => undefined)
    jar.set(LOGIN_CHALLENGE_COOKIE, '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
      expires: new Date(0),
    })
    return json({ redirectTo: user.emailVerifiedAt && user.onboardedAt ? '/dashboard' : '/register' })
  } catch {
    return error('LOGIN_UNAVAILABLE', 'Sign-in could not be completed. Try again later.', 500)
  }
}
