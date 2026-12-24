import { clearSessionCookie, revokeCurrent, validateSession } from '@/lib/auth/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function trustedOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin) return false
  try {
    const expectedOrigin = process.env.APP_URL ? new URL(process.env.APP_URL).origin : new URL(request.url).origin
    return new URL(origin).origin === origin && new URL(origin).origin === expectedOrigin
  } catch { return false }
}

export async function POST(request: Request) {
  if (!trustedOrigin(request)) return Response.json({ error: 'Request could not be verified.' }, { status: 403, headers: { 'Cache-Control': 'no-store' } })
  try {
    const validated = await validateSession()
    if (validated) await revokeCurrent(validated.session)
    else await clearSessionCookie()
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return Response.json({ error: 'Sign out could not be completed.' }, { status: 500, headers: { 'Cache-Control': 'no-store' } })
  }
}
