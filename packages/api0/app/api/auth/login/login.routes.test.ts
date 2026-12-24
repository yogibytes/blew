import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  db: {
    user: { findUnique: vi.fn() },
    apiKey: { findUnique: vi.fn(), updateMany: vi.fn() },
    otpChallenge: { updateMany: vi.fn() },
  },
  hashPassword: vi.fn(),
  verifyPassword: vi.fn(),
  signTicket: vi.fn(),
  verifyTicket: vi.fn(),
  hmacHash: vi.fn(),
  issueOtp: vi.fn(),
  invalidateActiveOtp: vi.fn(),
  verifyOtp: vi.fn(),
  createSession: vi.fn(),
  consumeRateLimits: vi.fn(),
  consumeRateLimit: vi.fn(),
  getClientIp: vi.fn(),
  getClientIpBucket: vi.fn(),
  verifyTurnstile: vi.fn(),
  sendOtpEmail: vi.fn(),
  sendNewDeviceLoginAlert: vi.fn(),
  cookieJar: { get: vi.fn(), set: vi.fn() },
}))

vi.mock('../../../../lib/db', () => ({ db: mocks.db }))
vi.mock('../../../../lib/auth/crypto', () => ({
  hashPassword: mocks.hashPassword,
  verifyPassword: mocks.verifyPassword,
  signTicket: mocks.signTicket,
  verifyTicket: mocks.verifyTicket,
  hmacHash: mocks.hmacHash,
}))
vi.mock('../../../../lib/auth/otp', () => ({
  OtpCooldownError: class OtpCooldownError extends Error {},
  OtpVerificationError: class OtpVerificationError extends Error {},
  invalidateActiveOtp: mocks.invalidateActiveOtp,
  issueOtp: mocks.issueOtp,
  verifyOtp: mocks.verifyOtp,
}))
vi.mock('../../../../lib/auth/session', () => ({
  createSession: mocks.createSession,
  getSessionCookieName: () => 'blew_session',
}))
vi.mock('../../../../lib/auth/rate-limit', () => ({
  consumeRateLimits: mocks.consumeRateLimits,
  consumeRateLimit: mocks.consumeRateLimit,
  getClientIp: mocks.getClientIp,
  getClientIpBucket: mocks.getClientIpBucket,
}))
vi.mock('../../../../lib/auth/turnstile', () => ({ verifyTurnstile: mocks.verifyTurnstile }))
vi.mock('../../../../lib/auth/mailer', () => ({
  sendOtpEmail: mocks.sendOtpEmail,
  sendNewDeviceLoginAlert: mocks.sendNewDeviceLoginAlert,
}))
vi.mock('next/headers', () => ({ cookies: vi.fn(async () => mocks.cookieJar) }))

import { POST as credentials } from './credentials/route'
import { POST as verifyLoginOtp } from './verify-otp/route'
import { POST as apiKeyLogin, authenticateBearer } from './api-key/route'
import { POST as resendOtp } from '../otp/resend/route'

const userId = '11111111-1111-4111-8111-111111111111'
const challengeId = '22222222-2222-4222-8222-222222222222'

function post(body: unknown, extraHeaders: Record<string, string> = {}) {
  return new Request('https://blew.test/api/auth/login', {
    method: 'POST',
    headers: { Origin: 'https://blew.test', 'Content-Type': 'application/json', ...extraHeaders },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  process.env.APP_URL = 'https://blew.test'
  mocks.hashPassword.mockResolvedValue('dummy-hash')
  mocks.verifyPassword.mockResolvedValue(false)
  mocks.signTicket.mockReturnValue('signed-ticket')
  mocks.verifyTicket.mockReturnValue(null)
  mocks.hmacHash.mockReturnValue('a'.repeat(64))
  mocks.db.user.findUnique.mockResolvedValue(null)
  mocks.db.apiKey.findUnique.mockResolvedValue(null)
  mocks.db.apiKey.updateMany.mockResolvedValue({ count: 1 })
  mocks.db.otpChallenge.updateMany.mockResolvedValue({ count: 1 })
  mocks.issueOtp.mockResolvedValue({ challengeId, code: '123456' })
  mocks.invalidateActiveOtp.mockResolvedValue(undefined)
  mocks.verifyOtp.mockResolvedValue({ userId, purpose: 'LOGIN' })
  mocks.createSession.mockResolvedValue({ id: 'session-id' })
  mocks.consumeRateLimits.mockResolvedValue({ allowed: true, retryAfter: 0 })
  mocks.consumeRateLimit.mockResolvedValue({ allowed: true, retryAfter: 0 })
  mocks.getClientIp.mockReturnValue('198.51.100.10')
  mocks.getClientIpBucket.mockReturnValue('198.51.100.10')
  mocks.verifyTurnstile.mockResolvedValue(true)
  mocks.sendOtpEmail.mockResolvedValue(undefined)
  mocks.sendNewDeviceLoginAlert.mockResolvedValue(undefined)
  mocks.cookieJar.get.mockReturnValue({ value: 'signed-ticket' })
})

describe('Stage 4 login routes', () => {
  it('gives unknown emails the same credentials response and a decoy challenge', async () => {
    const response = await credentials(post({ email: 'person@example.com', password: 'Long-Phrase-938!Blue', turnstileToken: 'token' }))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'otp_required' })
    expect(mocks.issueOtp).not.toHaveBeenCalled()
    expect(mocks.signTicket).toHaveBeenCalledWith(expect.objectContaining({ decoy: true }), 600)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it('issues a real OTP only after the password is verified', async () => {
    mocks.db.user.findUnique.mockResolvedValue({ id: userId, email: 'person@example.com', passwordHash: 'stored', lockedUntil: null })
    mocks.verifyPassword.mockResolvedValue(true)
    const response = await credentials(post({ email: 'person@example.com', password: 'Long-Phrase-938!Blue', turnstileToken: 'token' }))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'otp_required' })
    expect(mocks.issueOtp).toHaveBeenCalledWith(userId, 'LOGIN')
    expect(mocks.sendOtpEmail).toHaveBeenCalledWith('person@example.com', '123456')
    expect(mocks.signTicket).toHaveBeenCalledWith(expect.objectContaining({ userId, challengeId, decoy: false }), 600)
  })

  it('does not report OTP sign-in as ready when email delivery fails', async () => {
    mocks.db.user.findUnique.mockResolvedValue({ id: userId, email: 'person@example.com', passwordHash: 'stored', lockedUntil: null })
    mocks.verifyPassword.mockResolvedValue(true)
    mocks.sendOtpEmail.mockRejectedValue(new Error('provider unavailable'))

    const response = await credentials(post({ email: 'person@example.com', password: 'Long-Phrase-938!Blue', turnstileToken: 'token' }))

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({
      error: { code: 'EMAIL_DELIVERY_UNAVAILABLE', message: 'Sign-in could not be completed. Try again later.' },
    })
    expect(mocks.invalidateActiveOtp).toHaveBeenCalledWith(challengeId, userId, 'LOGIN')
    expect(mocks.cookieJar.set).not.toHaveBeenCalled()
  })

  it('updates the signed login challenge when a replacement OTP is sent', async () => {
    const replacementChallengeId = '33333333-3333-4333-8333-333333333333'
    mocks.verifyTicket.mockReturnValue({ purpose: 'LOGIN', userId, challengeId, decoy: false })
    mocks.db.user.findUnique.mockResolvedValue({
      id: userId, email: 'person@example.com', emailVerifiedAt: new Date(),
    })
    mocks.issueOtp.mockResolvedValue({ challengeId: replacementChallengeId, code: '654321' })

    const response = await resendOtp(post({ purpose: 'LOGIN' }))

    expect(response.status).toBe(200)
    expect(mocks.sendOtpEmail).toHaveBeenCalledWith('person@example.com', '654321')
    expect(mocks.signTicket).toHaveBeenCalledWith({
      purpose: 'LOGIN', userId, challengeId: replacementChallengeId, decoy: false,
    }, 600)
    expect(mocks.cookieJar.set).toHaveBeenCalledWith('blew_login_challenge', 'signed-ticket', expect.objectContaining({ maxAge: 600 }))
  })

  it('creates a session only after a valid login OTP and selects the right redirect', async () => {
    mocks.verifyTicket.mockReturnValue({ purpose: 'LOGIN', userId, challengeId, decoy: false })
    mocks.db.user.findUnique.mockResolvedValue({
      id: userId, email: 'person@example.com', emailVerifiedAt: new Date(), onboardedAt: new Date(), lockedUntil: null,
    })
    const response = await verifyLoginOtp(post({ code: '123456' }))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ redirectTo: '/dashboard' })
    expect(mocks.verifyOtp).toHaveBeenCalledWith(challengeId, '123456')
    expect(mocks.createSession).toHaveBeenCalledWith(userId, 'EMAIL_OTP', expect.any(Headers))
    expect(mocks.sendNewDeviceLoginAlert).toHaveBeenCalled()
  })

  it('rejects malformed/decoy challenges without creating a session', async () => {
    const response = await verifyLoginOtp(post({ code: '123456' }))
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: { code: 'INVALID_OR_EXPIRED_CODE', message: 'Invalid or expired code.' } })
    expect(mocks.createSession).not.toHaveBeenCalled()
  })

  it('creates a read-only API-key session for an active onboarded key', async () => {
    mocks.db.apiKey.findUnique.mockResolvedValue({
      id: 'key-id', revokedAt: null, merchantId: 'merchant-id',
      merchant: { userId, user: { id: userId, onboardedAt: new Date() } },
    })
    const response = await apiKeyLogin(post({ apiKey: `mk_test_${'a'.repeat(64)}`, turnstileToken: 'token' }))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ redirectTo: '/dashboard' })
    expect(mocks.createSession).toHaveBeenCalledWith(userId, 'API_KEY', expect.any(Headers))
    expect(mocks.db.apiKey.updateMany).toHaveBeenCalled()
  })

  it('rejects bearer authentication when a session cookie is also present', async () => {
    const request = new Request('https://blew.test/api/private', {
      headers: { Authorization: `Bearer mk_test_${'a'.repeat(64)}`, Cookie: 'blew_session=present' },
    })
    expect(await authenticateBearer(request)).toBeNull()
    expect(mocks.db.apiKey.findUnique).not.toHaveBeenCalled()
  })
})
