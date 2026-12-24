import { beforeEach, describe, expect, it, vi } from 'vitest'

const { dbMock, cookieJar, headerBag } = vi.hoisted(() => ({
  dbMock: {
    session: {
      create: vi.fn(),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    $transaction: vi.fn(),
  },
  cookieJar: { get: vi.fn(), set: vi.fn(), delete: vi.fn() },
  headerBag: { get: vi.fn() },
}))

vi.mock('../db', () => ({ db: dbMock }))
vi.mock('next/headers', () => ({ cookies: async () => cookieJar, headers: async () => headerBag }))

import { AuthError, ABSOLUTE_SESSION_MS, IDLE_SESSION_MS, STEP_UP_WINDOW_MS, assertFreshStepUp, clearSessionCookie, createSession, getSessionCookieName, isSessionExpired, requireSession, revokeAll, validateSession } from './session'

beforeEach(() => {
  vi.clearAllMocks()
  process.env.PEPPER_SECRET = 'unit-test-pepper-value-with-at-least-32-characters'
  vi.stubEnv('NODE_ENV', 'test')
  headerBag.get.mockImplementation((name: string) => name === 'user-agent' ? 'Test Browser' : null)
})

describe('session lifecycle', () => {
  it('enforces both idle and absolute expiry', () => {
    const now = 1_800_000_000_000
    expect(isSessionExpired({ expiresAt: new Date(now + ABSOLUTE_SESSION_MS), lastActiveAt: new Date(now) }, now)).toBe(false)
    expect(isSessionExpired({ expiresAt: new Date(now + ABSOLUTE_SESSION_MS), lastActiveAt: new Date(now - IDLE_SESSION_MS) }, now)).toBe(true)
    expect(isSessionExpired({ expiresAt: new Date(now), lastActiveAt: new Date(now) }, now)).toBe(true)
  })

  it('uses a host-only secure cookie name in production and a development cookie otherwise', () => {
    expect(getSessionCookieName('production')).toBe('__Host-blew_session')
    expect(getSessionCookieName('development')).toBe('blew_session')
  })

  it('creates a hashed session with an absolute expiration and sets an HttpOnly cookie', async () => {
    const session = {
      id: 'session-id', userId: 'user-id', tokenHash: 'a'.repeat(64), authMethod: 'EMAIL_OTP',
      userAgent: 'Test Browser', ipAddress: null, lastStepUpAt: null, lastActiveAt: new Date(), expiresAt: new Date(Date.now() + ABSOLUTE_SESSION_MS),
    }
    dbMock.session.create.mockResolvedValue(session)

    await expect(createSession('user-id', 'EMAIL_OTP')).resolves.toBe(session)
    expect(dbMock.session.create.mock.calls[0][0].data.tokenHash).toMatch(/^[a-f0-9]{64}$/)
    expect(cookieJar.set).toHaveBeenCalledWith('blew_session', expect.any(String), expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/', maxAge: IDLE_SESSION_MS / 1_000 }))
  })

  it('revokes every session for a user and clears the current cookie', async () => {
    dbMock.session.deleteMany.mockResolvedValue({ count: 3 })
    await expect(revokeAll({ userId: 'user-id' })).resolves.toBe(3)
    expect(dbMock.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-id' } })
    expect(cookieJar.set).toHaveBeenCalledWith('blew_session', '', expect.objectContaining({ maxAge: 0, path: '/' }))
  })

  it('blocks API-key sessions from browser-protected operations by default', async () => {
    const now = new Date()
    cookieJar.get.mockReturnValue({ value: 'opaque-session-token' })
    dbMock.session.findUnique.mockResolvedValue({
      id: 'session-id', userId: 'user-id', tokenHash: 'a'.repeat(64), authMethod: 'API_KEY',
      userAgent: null, ipAddress: null, lastStepUpAt: null, lastActiveAt: now,
      expiresAt: new Date(now.getTime() + ABSOLUTE_SESSION_MS),
      user: { id: 'user-id', emailVerifiedAt: now, onboardedAt: now, merchant: null },
    })
    await expect(requireSession()).rejects.toMatchObject({ code: 'API_KEY_READ_ONLY', status: 403 })
  })

  it('validates a session without mutating cookies during server rendering', async () => {
    const now = new Date()
    cookieJar.get.mockReturnValue({ value: 'opaque-session-token' })
    const record = {
      id: 'session-id', userId: 'user-id', tokenHash: 'a'.repeat(64), authMethod: 'EMAIL_OTP',
      userAgent: null, ipAddress: null, lastStepUpAt: null, lastActiveAt: now,
      expiresAt: new Date(now.getTime() + ABSOLUTE_SESSION_MS),
      user: { id: 'user-id', emailVerifiedAt: now, onboardedAt: now, merchant: null },
    }
    dbMock.session.findUnique.mockResolvedValue(record)

    await expect(validateSession(undefined, { refreshCookie: false })).resolves.toMatchObject({ session: record, user: record.user })
    expect(cookieJar.set).not.toHaveBeenCalled()
    expect(cookieJar.delete).not.toHaveBeenCalled()
  })

  it('does not clear an expired session cookie during server rendering', async () => {
    const now = new Date()
    cookieJar.get.mockReturnValue({ value: 'opaque-session-token' })
    dbMock.session.findUnique.mockResolvedValue({
      id: 'session-id', tokenHash: 'a'.repeat(64), lastActiveAt: new Date(now.getTime() - IDLE_SESSION_MS),
      expiresAt: new Date(now.getTime() + ABSOLUTE_SESSION_MS),
    })
    dbMock.session.deleteMany.mockResolvedValue({ count: 1 })

    await expect(validateSession(undefined, { refreshCookie: false })).resolves.toBeNull()
    expect(cookieJar.set).not.toHaveBeenCalled()
    expect(dbMock.session.deleteMany).toHaveBeenCalledOnce()
  })

  it('expires step-up at exactly five minutes', () => {
    const now = 1_800_000_000_000
    expect(() => assertFreshStepUp({ lastStepUpAt: new Date(now - STEP_UP_WINDOW_MS + 1) }, now)).not.toThrow()
    expect(() => assertFreshStepUp({ lastStepUpAt: new Date(now - STEP_UP_WINDOW_MS) }, now)).toThrowError(AuthError)
  })

  it('clears cookie without exposing a reusable token', async () => {
    await clearSessionCookie('production')
    expect(cookieJar.set).toHaveBeenCalledWith('__Host-blew_session', '', expect.objectContaining({ secure: true, maxAge: 0 }))
  })
})
