import { db } from '../../../../../../lib/db'
import { AuthError, requireSession } from '../../../../../../lib/auth/session'
import { consumeRateLimit } from '../../../../../../lib/auth/rate-limit'
import { businessKycSchema } from '../../../../../../lib/validations/kyc.schema'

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

function progress(step: string): number {
  return ({ STAGE_1_COMPLETE: 0, KYC_PERSONAL: 1, KYC_BUSINESS: 2, KYC_BANKING: 3, COMPLETED: 4 } as Record<string, number>)[step] ?? -1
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
  if (length > 8_192) return error('INVALID_REQUEST', 'Request is invalid.', 400)
  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return error('INVALID_REQUEST', 'Request is invalid.', 400)
  }
  const parsed = businessKycSchema.safeParse(payload)
  if (!parsed.success) return error('INVALID_REQUEST', 'Request is invalid.', 400)

  try {
    const onboardingStep = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${validated.user.id}::uuid FOR UPDATE`
      const user = await tx.user.findUnique({ where: { id: validated.user.id }, select: { emailVerifiedAt: true, onboardedAt: true, onboardingStep: true } })
      if (!user?.emailVerifiedAt || user.onboardedAt || progress(user.onboardingStep) < progress('KYC_PERSONAL') || user.onboardingStep === 'COMPLETED') {
        throw new Error('REGISTRATION_STATE_INVALID')
      }

      const merchant = await tx.merchant.findUnique({ where: { userId: validated.user.id } })
      if (!merchant?.fullName || !merchant.residentialAddress || !merchant.mobile) throw new Error('REGISTRATION_STATE_INVALID')

      const nextStep = progress(user.onboardingStep) >= progress('KYC_BUSINESS') ? user.onboardingStep : 'KYC_BUSINESS'
      await tx.merchant.update({
        where: { userId: validated.user.id },
        data: {
          businessName: parsed.data.businessName,
          businessCategory: parsed.data.businessCategory,
          workDescription: parsed.data.workDescription,
        },
      })
      await tx.user.update({ where: { id: validated.user.id }, data: { onboardingStep: nextStep } })
      return nextStep
    })
    return json({ onboardingStep })
  } catch (cause) {
    if (cause instanceof Error && cause.message === 'REGISTRATION_STATE_INVALID') {
      return error('ONBOARDING_STEP_INVALID', 'Complete the previous registration steps first.', 409)
    }
    return error('REGISTRATION_UNAVAILABLE', 'Registration could not be updated. Try again later.', 500)
  }
}
