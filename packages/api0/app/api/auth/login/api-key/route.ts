import { cookies } from 'next/headers'
import { db } from '../../../../../lib/db'
import { hmacHash } from '../../../../../lib/auth/crypto'
import { createSession, getSessionCookieName } from '../../../../../lib/auth/session'
import { consumeRateLimit, getClientIp, getClientIpBucket } from '../../../../../lib/auth/rate-limit'
import { verifyTurnstile } from '../../../../../lib/auth/turnstile'
import { apiKeyLoginSchema } from '../../../../../lib/validations/auth.schema'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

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
  try { return new URL(origin).origin === origin && new URL(origin).origin === new URL(appUrl).origin } catch { return false }
}

function hasCookie(request: Request, name: string): boolean {
  return (request.headers.get('cookie') ?? '').split(';').some((part) => part.trim().startsWith(`${name}=`))
}

export async function authenticateBearer(request: Request) {
  const authorization = request.headers.get('authorization') ?? ''
  const match = /^Bearer (mk_(?:test|live)_[a-f0-9]{64})$/i.exec(authorization)
  if (!match || hasCookie(request, getSessionCookieName()) || hasCookie(request, '__Host-blew_session')) return null
  const key = await db.apiKey.findUnique({
    where: { keyHash: hmacHash(match[1]) },
    include: { merchant: { include: { user: true } } },
  })
  if (!key || key.revokedAt || !key.merchant.user.onboardedAt) return null
  await db.apiKey.updateMany({ where: { id: key.id, revokedAt: null }, data: { lastUsedAt: new Date() } })
  return { key, merchant: key.merchant, user: key.merchant.user }
}

export async function POST(request: Request): Promise<Response> {
  if (!hasTrustedOrigin(request)) return error('ORIGIN_FORBIDDEN', 'Request could not be verified.', 403)
  if (Number(request.headers.get('content-length') ?? 0) > 4_096) return error('INVALID_REQUEST', 'Request is invalid.', 400)
  let payload: unknown
  try { payload = await request.json() } catch { return error('INVALID_REQUEST', 'Request is invalid.', 400) }
  const parsed = apiKeyLoginSchema.safeParse(payload)
  if (!parsed.success) return error('INVALID_REQUEST', 'Request is invalid.', 400)

  const ip = getClientIp(request.headers)
  const ipBucket = getClientIpBucket(request.headers)
  if (!ip || !ipBucket) return error('REQUEST_FORBIDDEN', 'Request could not be verified.', 403)
  const limit = await consumeRateLimit('apiKeyLoginIp', ipBucket)
  if (!limit.allowed) return error('RATE_LIMITED', 'Please wait before trying again.', 429)
  if (!(await verifyTurnstile(parsed.data.turnstileToken, ip))) {
    return error('BOT_CHECK_FAILED', 'Request could not be verified.', 403)
  }

  try {
    const keyHash = hmacHash(parsed.data.apiKey)
    const key = await db.apiKey.findUnique({
      where: { keyHash },
      include: { merchant: { include: { user: true } } },
    })
    if (!key || key.revokedAt || !key.merchant.user.onboardedAt) {
      return error('INVALID_API_KEY', 'API key is invalid or unavailable.', 401)
    }
    const updated = await db.apiKey.updateMany({
      where: { id: key.id, revokedAt: null },
      data: { lastUsedAt: new Date() },
    })
    if (updated.count !== 1) return error('INVALID_API_KEY', 'API key is invalid or unavailable.', 401)

    await createSession(key.merchant.userId, 'API_KEY', request.headers)
    return json({ redirectTo: '/dashboard' })
  } catch {
    return error('LOGIN_UNAVAILABLE', 'Sign-in could not be completed. Try again later.', 500)
  }
}
