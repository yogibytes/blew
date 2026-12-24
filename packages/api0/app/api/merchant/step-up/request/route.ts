import { AuthError, requireSession } from '../../../../../lib/auth/session'
import { issueOtp, OtpCooldownError } from '../../../../../lib/auth/otp'
import { consumeRateLimit } from '../../../../../lib/auth/rate-limit'
import { sendOtpEmail } from '../../../../../lib/auth/mailer'
import { stepUpRequestSchema } from '../../../../../lib/validations/auth.schema'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }
function json(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  return Response.json(body, { status, headers: { ...NO_STORE, ...headers } })
}
function error(code: string, message: string, status: number, headers: HeadersInit = {}): Response {
  return json({ error: { code, message } }, status, headers)
}
function trustedOrigin(request: Request): boolean {
  const origin = request.headers.get('origin')
  const appUrl = process.env.APP_URL
  if (!origin || !appUrl) return false
  try { return new URL(origin).origin === origin && new URL(appUrl).origin === origin } catch { return false }
}

export async function POST(request: Request): Promise<Response> {
  if (!trustedOrigin(request)) return error('ORIGIN_FORBIDDEN', 'Request could not be verified.', 403)
  if (Number(request.headers.get('content-length') ?? 0) > 1024) return error('INVALID_REQUEST', 'Request is invalid.', 400)
  let payload: unknown
  try { payload = await request.json() } catch { return error('INVALID_REQUEST', 'Request is invalid.', 400) }
  if (!stepUpRequestSchema.safeParse(payload).success) return error('INVALID_REQUEST', 'Request is invalid.', 400)

  try {
    const validated = await requireSession({ requireOnboarded: true })
    const limit = await consumeRateLimit('stepUpUser', validated.user.id)
    if (!limit.allowed) return error('RATE_LIMITED', 'Please wait before trying again.', 429, { 'Retry-After': String(limit.retryAfter) })
    try {
      const challenge = await issueOtp(validated.user.id, 'STEP_UP_ACTION')
      await sendOtpEmail(validated.user.email, challenge.code)
    } catch (cause) {
      if (!(cause instanceof OtpCooldownError)) throw cause
      return error('RATE_LIMITED', 'Please wait before requesting another code.', 429, { 'Retry-After': String(cause.retryAfter) })
    }
    return json({ status: 'otp_sent' })
  } catch (cause) {
    if (cause instanceof AuthError) return error(cause.code, 'A verified account session is required.', cause.status)
    return error('STEP_UP_UNAVAILABLE', 'Verification could not be completed. Try again later.', 500)
  }
}
