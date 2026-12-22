import { cookies, headers } from 'next/headers'
import type { AuthMethod, Merchant, Session, User } from '@prisma/client'
import { db } from '../db'
import { generateSessionToken, hmacHash } from './crypto'
import { getClientIp } from './rate-limit'

export const IDLE_SESSION_MS = 7 * 24 * 60 * 60 * 1_000
export const ABSOLUTE_SESSION_MS = 30 * 24 * 60 * 60 * 1_000
export const SESSION_ACTIVITY_REFRESH_MS = 5 * 60 * 1_000
export const STEP_UP_WINDOW_MS = 5 * 60 * 1_000
export const SESSION_COOKIE_NAME = 'blew_session'
export const PRODUCTION_SESSION_COOKIE_NAME = '__Host-blew_session'

export type AuthErrorCode =
  | 'UNAUTHENTICATED'
  | 'EMAIL_VERIFICATION_REQUIRED'
  | 'API_KEY_READ_ONLY'
  | 'ONBOARDING_REQUIRED'
  | 'SESSION_ROTATED'
  | 'STEP_UP_REQUIRED'

export class AuthError extends Error {
  constructor(
    public readonly code: AuthErrorCode,
    public readonly status: 401 | 403,
    message = code,
  ) {
    super(message)
    this.name = 'AuthError'
  }
}

export type ValidatedSession = {
  session: Session
  user: User & { merchant: Merchant | null }
  merchant: Merchant | null
}

export type RequireSessionOptions = {
  allowRestricted?: boolean
  allowApiKeySession?: boolean
  requireOnboarded?: boolean
  refreshCookie?: boolean
}

export type ValidateSessionOptions = Pick<RequireSessionOptions, 'refreshCookie'>

export function getSessionCookieName(environment = process.env.NODE_ENV): string {
  return environment === 'production' ? PRODUCTION_SESSION_COOKIE_NAME : SESSION_COOKIE_NAME
}

export function isSessionExpired(session: Pick<Session, 'expiresAt' | 'lastActiveAt'>, now = Date.now()): boolean {
  return session.expiresAt.getTime() <= now || now - session.lastActiveAt.getTime() >= IDLE_SESSION_MS
}

export async function setSessionCookie(token: string, environment = process.env.NODE_ENV): Promise<void> {
  const jar = await cookies()
  jar.set(getSessionCookieName(environment), token, {
    httpOnly: true,
    secure: environment === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: Math.floor(IDLE_SESSION_MS / 1_000),
  })
}

export async function clearSessionCookie(environment = process.env.NODE_ENV): Promise<void> {
  const jar = await cookies()
  jar.set(getSessionCookieName(environment), '', {
    httpOnly: true,
    secure: environment === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
    expires: new Date(0),
  })
}

async function readSessionToken(): Promise<string | null> {
  const jar = await cookies()
  const token = jar.get(getSessionCookieName())?.value
  return typeof token === 'string' && token.length > 0 && token.length <= 128 ? token : null
}

function safeHeader(value: string | null, maxLength: number): string | null {
  if (!value) return null
  const sanitized = value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, maxLength)
  return sanitized || null
}

export async function createSession(
  userId: string,
  authMethod: AuthMethod,
  requestHeaders?: Pick<Headers, 'get'>,
): Promise<Session> {
  const sourceHeaders = requestHeaders ?? await headers()
  const now = new Date()
  const token = generateSessionToken()
  const session = await db.session.create({
    data: {
      userId,
      tokenHash: hmacHash(token),
      authMethod,
      userAgent: safeHeader(sourceHeaders.get('user-agent'), 512),
      ipAddress: getClientIp(sourceHeaders),
      lastActiveAt: now,
      expiresAt: new Date(now.getTime() + ABSOLUTE_SESSION_MS),
    },
  })
  await setSessionCookie(token)
  return session
}

export async function validateSession(rawToken?: string, options: ValidateSessionOptions = {}): Promise<ValidatedSession | null> {
  const token = rawToken ?? await readSessionToken()
  if (!token || token.length > 128) return null

  const tokenHash = hmacHash(token)
  const record = await db.session.findUnique({
    where: { tokenHash },
    include: { user: { include: { merchant: true } } },
  })
  if (!record) return null

  const now = Date.now()
  if (isSessionExpired(record, now)) {
    await db.session.deleteMany({ where: { id: record.id, tokenHash } })
    if (rawToken === undefined && options.refreshCookie !== false) await clearSessionCookie()
    return null
  }

  let current = record
  if (now - record.lastActiveAt.getTime() >= SESSION_ACTIVITY_REFRESH_MS) {
    const refreshedAt = new Date(now)
    const update = await db.session.updateMany({
      where: { id: record.id, tokenHash, lastActiveAt: record.lastActiveAt },
      data: { lastActiveAt: refreshedAt },
    })
    if (update.count === 1) {
      current = { ...record, lastActiveAt: refreshedAt }
    } else {
      const latest = await db.session.findUnique({
        where: { tokenHash },
        include: { user: { include: { merchant: true } } },
      })
      if (!latest || isSessionExpired(latest, now)) return null
      current = latest
    }
  }

  if (options.refreshCookie !== false) await setSessionCookie(token)
  return { session: current, user: current.user, merchant: current.user.merchant }
}

export async function rotateSession(
  current: Session,
  options: { lastStepUpAt?: Date | null } = {},
): Promise<Session> {
  const token = generateSessionToken()
  const now = new Date()
  const session = await db.$transaction(async (tx) => {
    const revoked = await tx.session.deleteMany({ where: { id: current.id, tokenHash: current.tokenHash } })
    if (revoked.count !== 1) throw new AuthError('SESSION_ROTATED', 401)
    return tx.session.create({
      data: {
        userId: current.userId,
        tokenHash: hmacHash(token),
        authMethod: current.authMethod,
        userAgent: current.userAgent,
        ipAddress: current.ipAddress,
        lastActiveAt: now,
        lastStepUpAt: options.lastStepUpAt === undefined ? current.lastStepUpAt : options.lastStepUpAt,
        expiresAt: current.expiresAt,
      },
    })
  })
  await setSessionCookie(token)
  return session
}

export async function revokeCurrent(current?: Pick<Session, 'id' | 'tokenHash'>): Promise<void> {
  if (current) {
    await db.session.deleteMany({ where: { id: current.id, tokenHash: current.tokenHash } })
  } else {
    const token = await readSessionToken()
    if (token) await db.session.deleteMany({ where: { tokenHash: hmacHash(token) } })
  }
  await clearSessionCookie()
}

export async function revokeAll(current: Pick<Session, 'userId'>): Promise<number> {
  const result = await db.session.deleteMany({ where: { userId: current.userId } })
  await clearSessionCookie()
  return result.count
}

export async function markStepUp(current: Session): Promise<Session> {
  return rotateSession(current, { lastStepUpAt: new Date() })
}

export function assertFreshStepUp(session: Pick<Session, 'lastStepUpAt'>, now = Date.now()): void {
  if (!session.lastStepUpAt || now - session.lastStepUpAt.getTime() >= STEP_UP_WINDOW_MS) {
    throw new AuthError('STEP_UP_REQUIRED', 403)
  }
}

export async function requireSession(options: RequireSessionOptions = {}): Promise<ValidatedSession> {
  const validated = await validateSession(undefined, { refreshCookie: options.refreshCookie })
  if (!validated) throw new AuthError('UNAUTHENTICATED', 401)

  if (validated.session.authMethod === 'API_KEY' && !options.allowApiKeySession) {
    throw new AuthError('API_KEY_READ_ONLY', 403)
  }
  if (!validated.user.emailVerifiedAt && !options.allowRestricted) {
    throw new AuthError('EMAIL_VERIFICATION_REQUIRED', 403)
  }
  if (options.requireOnboarded && !validated.user.onboardedAt) {
    throw new AuthError('ONBOARDING_REQUIRED', 403)
  }

  return validated
}
