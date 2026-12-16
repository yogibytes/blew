import { db } from '../../../../../lib/db'
import { AuthError, markStepUp, requireSession } from '../../../../../lib/auth/session'
import { verifyOtp, OtpVerificationError } from '../../../../../lib/auth/otp'
import { stepUpVerifySchema } from '../../../../../lib/validations/auth.schema'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
function json(body: unknown, status = 200): Response { return Response.json(body, { status, headers: NO_STORE }) }
function error(code: string, message: string, status: number): Response { return json({ error: { code, message } }, status) }
function trustedOrigin(request: Request): boolean {
  const origin = request.headers.get('origin')
  const appUrl = process.env.APP_URL
  if (!origin || !appUrl) return false
  try { return new URL(origin).origin === origin && new URL(appUrl).origin === origin } catch { return false }
}

export async function POST(request: Request): Promise<Response> {
  if (!trustedOrigin(request)) return error('ORIGIN_FORBIDDEN', 'Request could not be verified.', 403)
  if (Number(request.headers.get('content-length') ?? 0) > 4096) return error('INVALID_REQUEST', 'Request is invalid.', 400)
  let payload: unknown
  try { payload = await request.json() } catch { return error('INVALID_REQUEST', 'Request is invalid.', 400) }
  const parsed = stepUpVerifySchema.safeParse(payload)
  if (!parsed.success) return error('INVALID_REQUEST', 'Request is invalid.', 400)

  try {
    const validated = await requireSession({ requireOnboarded: true })
    const challenge = await db.otpChallenge.findFirst({
      where: { userId: validated.user.id, purpose: 'STEP_UP_ACTION', consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    })
    if (!challenge || !UUID_PATTERN.test(challenge.id)) return error('INVALID_CODE', 'Invalid or expired code.', 400)
    try { await verifyOtp(challenge.id, parsed.data.code) } catch (cause) {
      if (cause instanceof OtpVerificationError) return error('INVALID_CODE', 'Invalid or expired code.', 400)
      throw cause
    }
    await markStepUp(validated.session)
    return json({ validForSeconds: 300 })
  } catch (cause) {
    if (cause instanceof AuthError) return error(cause.code, 'A verified account session is required.', cause.status)
    return error('STEP_UP_UNAVAILABLE', 'Verification could not be completed. Try again later.', 500)
  }
}
