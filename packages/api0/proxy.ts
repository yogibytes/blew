import { NextResponse, type NextRequest } from 'next/server'
import { authEnabled } from './lib/auth/availability'

export function proxy(request: NextRequest) {
  if (authEnabled) return NextResponse.next()

  if (request.method === 'GET' && request.headers.get('accept')?.includes('text/html')) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  return NextResponse.json(
    { code: 'AUTH_COMING_SOON', message: 'Authentication is coming soon.' },
    { status: 503, headers: { 'Cache-Control': 'no-store' } },
  )
}

export const config = {
  matcher: ['/api/auth/:path*'],
}
