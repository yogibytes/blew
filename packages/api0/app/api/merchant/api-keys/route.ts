import { db } from '../../../../lib/db'
import { generateApiKey } from '../../../../lib/auth/crypto'
import { assertFreshStepUp, AuthError, requireSession } from '../../../../lib/auth/session'
import { createApiKeySchema } from '../../../../lib/validations/auth.schema'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'no-store' }
function json(body: unknown, status = 200, headers: HeadersInit = {}): Response { return Response.json(body, { status, headers: { ...NO_STORE, ...headers } }) }
function error(code: string, message: string, status: number): Response { return json({ error: { code, message } }, status) }
function trustedOrigin(request: Request): boolean {
  const origin = request.headers.get('origin')
  const appUrl = process.env.APP_URL
  if (!origin || !appUrl) return false
  try { return new URL(origin).origin === origin && new URL(appUrl).origin === origin } catch { return false }
}
async function authorized() {
  const validated = await requireSession({ requireOnboarded: true })
  if (!validated.merchant) throw new AuthError('ONBOARDING_REQUIRED', 403)
  return validated
}

export async function GET(): Promise<Response> {
  try {
    const { merchant } = await authorized()
    const keys = await db.apiKey.findMany({
      where: { merchantId: merchant!.id },
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, prefix: true, environment: true, scopes: true, lastUsedAt: true, revokedAt: true, createdAt: true },
    })
    return json({ keys })
  } catch (cause) {
    if (cause instanceof AuthError) return error(cause.code, 'A verified merchant session is required.', cause.status)
    return error('API_KEYS_UNAVAILABLE', 'API keys could not be loaded.', 500)
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!trustedOrigin(request)) return error('ORIGIN_FORBIDDEN', 'Request could not be verified.', 403)
  if (Number(request.headers.get('content-length') ?? 0) > 4096) return error('INVALID_REQUEST', 'Request is invalid.', 400)
  let payload: unknown
  try { payload = await request.json() } catch { return error('INVALID_REQUEST', 'Request is invalid.', 400) }
  const parsed = createApiKeySchema.safeParse(payload)
  if (!parsed.success) return error('INVALID_REQUEST', 'Request is invalid.', 400)
  try {
    const validated = await authorized()
    assertFreshStepUp(validated.session)
    const generated = generateApiKey(parsed.data.environment)
    const key = await db.apiKey.create({ data: {
      merchantId: validated.merchant!.id,
      name: parsed.data.name,
      prefix: generated.prefix,
      keyHash: generated.hash,
      environment: parsed.data.environment,
      scopes: parsed.data.scopes,
    }, select: { id: true } })
    if (!key.id) return error('API_KEY_UNAVAILABLE', 'API key could not be created.', 500)
    return json({ apiKey: generated.raw, prefix: generated.prefix })
  } catch (cause) {
    if (cause instanceof AuthError) return error(cause.code, cause.code === 'STEP_UP_REQUIRED' ? 'Verify your identity before continuing.' : 'A verified merchant session is required.', cause.status)
    return error('API_KEY_UNAVAILABLE', 'API key could not be created.', 500)
  }
}

export async function DELETE(request: Request): Promise<Response> {
  if (!trustedOrigin(request)) return error('ORIGIN_FORBIDDEN', 'Request could not be verified.', 403)
  const id = new URL(request.url).searchParams.get('id')
  if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return error('INVALID_REQUEST', 'Request is invalid.', 400)
  try {
    const validated = await authorized()
    assertFreshStepUp(validated.session)
    const result = await db.apiKey.updateMany({ where: { id, merchantId: validated.merchant!.id, revokedAt: null }, data: { revokedAt: new Date() } })
    if (result.count !== 1) return error('API_KEY_NOT_FOUND', 'API key is unavailable.', 404)
    return new Response(null, { status: 204, headers: NO_STORE })
  } catch (cause) {
    if (cause instanceof AuthError) return error(cause.code, cause.code === 'STEP_UP_REQUIRED' ? 'Verify your identity before continuing.' : 'A verified merchant session is required.', cause.status)
    return error('API_KEY_UNAVAILABLE', 'API key could not be revoked.', 500)
  }
}
