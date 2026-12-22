import { cookies } from 'next/headers'
import { db } from '../../../../../lib/db'
import { hashPassword, signTicket, verifyPassword } from '../../../../../lib/auth/crypto'
import { invalidateActiveOtp, issueOtp, OtpCooldownError } from '../../../../../lib/auth/otp'
import { consumeRateLimits, getClientIp, getClientIpBucket } from '../../../../../lib/auth/rate-limit'
import { verifyTurnstile } from '../../../../../lib/auth/turnstile'
import { sendOtpEmail } from '../../../../../lib/auth/mailer'
import { normalizeEmail } from '../../../../../lib/auth/email-normalize'
import { loginCredentialsSchema } from '../../../../../lib/validations/auth.schema'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const LOGIN_CHALLENGE_COOKIE = 'blew_login_challenge'
export const LOGIN_CHALLENGE_LIFETIME_SECONDS = 600
const DUMMY_PASSWORD_HASH = hashPassword('blew-dummy-login-password-that-is-never-used')
const NO_STORE = { 'Cache-Control': 'no-store' }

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
    return new URL(origin).origin === origin && new URL(origin).origin === new URL(appUrl).origin
  } catch {
    return false
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!hasTrustedOrigin(request)) return error('ORIGIN_FORBIDDEN', 'Request could not be verified.', 403)
  if (Number(request.headers.get('content-length') ?? 0) > 16_384) return error('INVALID_REQUEST', 'Request is invalid.', 400)

  let payload: unknown
  try { payload = await request.json() } catch { return error('INVALID_REQUEST', 'Request is invalid.', 400) }
  const parsed = loginCredentialsSchema.safeParse(payload)
  if (!parsed.success) return error('INVALID_REQUEST', 'Request is invalid.', 400)

  const email = normalizeEmail(parsed.data.email)
  const ip = getClientIp(request.headers)
  const ipBucket = getClientIpBucket(request.headers)
  if (!ip || !ipBucket) return error('REQUEST_FORBIDDEN', 'Request could not be verified.', 403)
  const limits = await consumeRateLimits([
    { name: 'loginCredentialsIp', identifier: ipBucket },
    { name: 'loginCredentialsEmail', identifier: email },
  ])
  if (!limits.allowed) return error('RATE_LIMITED', 'Please wait before trying again.', 429)

  if (!(await verifyTurnstile(parsed.data.turnstileToken, ip))) {
    return error('BOT_CHECK_FAILED', 'Request could not be verified.', 403)
  }

  try {
    const user = await db.user.findUnique({
      where: { email },
      select: { id: true, email: true, passwordHash: true, lockedUntil: true },
    })
    const passwordMatches = user
      ? await verifyPassword(user.passwordHash, parsed.data.password)
      : await verifyPassword(await DUMMY_PASSWORD_HASH, parsed.data.password)
    const accountUnlocked = !user?.lockedUntil || user.lockedUntil.getTime() <= Date.now()
    let challengeId: string | null = null

    if (user && passwordMatches && accountUnlocked) {
      try {
        const challenge = await issueOtp(user.id, 'LOGIN')
        challengeId = challenge.challengeId
        try {
          await sendOtpEmail(user.email, challenge.code)
        } catch {
          console.error('[Login OTP] Email delivery failed.')
          await invalidateActiveOtp(challenge.challengeId, user.id, 'LOGIN')
          return error('EMAIL_DELIVERY_UNAVAILABLE', 'Sign-in could not be completed. Try again later.', 503)
        }
      } catch (cause) {
        if (!(cause instanceof OtpCooldownError)) throw cause
        const activeChallenge = await db.otpChallenge.findFirst({
          where: { userId: user.id, purpose: 'LOGIN', consumedAt: null, expiresAt: { gt: new Date() } },
          orderBy: { createdAt: 'desc' },
          select: { id: true },
        })
        challengeId = activeChallenge?.id ?? null
      }
    }

    const ticket = signTicket({
      purpose: 'LOGIN',
      userId: challengeId ? user?.id : null,
      challengeId,
      decoy: !challengeId,
    }, LOGIN_CHALLENGE_LIFETIME_SECONDS)
    const jar = await cookies()
    jar.set(LOGIN_CHALLENGE_COOKIE, ticket, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: LOGIN_CHALLENGE_LIFETIME_SECONDS,
    })
    return json({ status: 'otp_required' })
  } catch {
    return error('LOGIN_UNAVAILABLE', 'Sign-in could not be completed. Try again later.', 500)
  }
}
