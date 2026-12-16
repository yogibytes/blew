import { db } from '../../../../../lib/db'
import { generateApiKey } from '../../../../../lib/auth/crypto'
import { AuthError, requireSession } from '../../../../../lib/auth/session'
import { consumeRateLimit } from '../../../../../lib/auth/rate-limit'
import { registerCompleteSchema } from '../../../../../lib/validations/auth.schema'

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

  let validated: Awaited<ReturnType<typeof requireSession>>
  try {
    validated = await requireSession()
  } catch (cause) {
    if (cause instanceof AuthError) return error('AUTHENTICATION_REQUIRED', 'A verified registration session is required.', cause.status)
    return error('AUTHENTICATION_REQUIRED', 'A verified registration session is required.', 401)
  }

  const limit = await consumeRateLimit('stepUpUser', validated.user.id)
  if (!limit.allowed) {
    return error('RATE_LIMITED', 'Please wait before trying again.', 429, { 'Retry-After': String(limit.retryAfter) })
  }

  const length = Number(request.headers.get('content-length') ?? 0)
  if (length > 2_048) return error('INVALID_REQUEST', 'Request is invalid.', 400)
  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return error('INVALID_REQUEST', 'Request is invalid.', 400)
  }
  if (!registerCompleteSchema.safeParse(payload).success) return error('INVALID_REQUEST', 'Request is invalid.', 400)

  try {
    const key = generateApiKey('LIVE')
    const completed = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${validated.user.id}::uuid FOR UPDATE`
      const user = await tx.user.findUnique({
        where: { id: validated.user.id },
        include: { merchant: true },
      })
      if (!user) throw new Error('REGISTRATION_STATE_INVALID')
      if (user.onboardedAt || user.onboardingStep === 'COMPLETED') throw new Error('REGISTRATION_ALREADY_COMPLETE')
      const merchant = user.merchant
      if (
        !user.emailVerifiedAt ||
        user.onboardingStep !== 'KYC_BANKING' ||
        !merchant?.fullName ||
        !merchant.residentialAddress ||
        !merchant.mobile ||
        !merchant.businessName ||
        !merchant.businessCategory ||
        !merchant.workDescription ||
        !merchant.payoutAccountDetails
      ) {
        throw new Error('REGISTRATION_STATE_INVALID')
      }

      await tx.apiKey.create({
        data: {
          merchantId: merchant.id,
          name: 'Default Live Key',
          prefix: key.prefix,
          keyHash: key.hash,
          environment: 'LIVE',
          scopes: ['dashboard:read', 'payments:write'],
        },
      })
      await tx.user.update({
        where: { id: user.id },
        data: { onboardingStep: 'COMPLETED', onboardedAt: new Date() },
      })
      return true
    })

    return completed ? json({ apiKey: key.raw, prefix: key.prefix }) : error('ONBOARDING_STEP_INVALID', 'Complete the previous registration steps first.', 409)
  } catch (cause) {
    if (cause instanceof Error && cause.message === 'REGISTRATION_ALREADY_COMPLETE') {
      return error('REGISTRATION_ALREADY_COMPLETE', 'Registration is already complete.', 409)
    }
    if (cause instanceof Error && cause.message === 'REGISTRATION_STATE_INVALID') {
      return error('ONBOARDING_STEP_INVALID', 'Complete the previous registration steps first.', 409)
    }
    return error('REGISTRATION_UNAVAILABLE', 'Registration could not be completed. Try again later.', 500)
  }
}
