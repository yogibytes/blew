import { generateKeyPairSync, sign } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  db: {
    $transaction: vi.fn(),
    $queryRaw: vi.fn(),
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    otpChallenge: { findFirst: vi.fn() },
    merchant: { upsert: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
    apiKey: { create: vi.fn() },
  },
  hashPassword: vi.fn(),
  generateSessionToken: vi.fn(),
  generateApiKey: vi.fn(),
  encryptJson: vi.fn(),
  verifyTicket: vi.fn(),
  createSession: vi.fn(),
  setSessionCookie: vi.fn(),
  requireSession: vi.fn(),
  rotateSession: vi.fn(),
  issueOtp: vi.fn(),
  activateOtp: vi.fn(),
  verifyOtp: vi.fn(),
  consumeRateLimit: vi.fn(),
  consumeRateLimits: vi.fn(),
  getClientIp: vi.fn(),
  getClientIpBucket: vi.fn(),
  verifyTurnstile: vi.fn(),
  sendOtpEmail: vi.fn(),
  sendRegistrationAttemptAlert: vi.fn(),
  cookieJar: { get: vi.fn() },
}))

vi.mock('../../../../lib/db', () => ({ db: mocks.db }))
vi.mock('../../../../lib/auth/crypto', () => ({
  hashPassword: mocks.hashPassword,
  generateSessionToken: mocks.generateSessionToken,
  generateApiKey: mocks.generateApiKey,
  encryptJson: mocks.encryptJson,
  verifyTicket: mocks.verifyTicket,
}))
vi.mock('../../../../lib/auth/session', () => ({
  AuthError: class AuthError extends Error {
    constructor(public code: string, public status: number) { super(code) }
  },
  createSession: mocks.createSession,
  setSessionCookie: mocks.setSessionCookie,
  requireSession: mocks.requireSession,
  rotateSession: mocks.rotateSession,
}))
vi.mock('../../../../lib/auth/otp', () => ({
  OtpCooldownError: class OtpCooldownError extends Error {
    constructor(public retryAfter: number) { super('cooldown') }
  },
  OtpVerificationError: class OtpVerificationError extends Error {},
  issueOtp: mocks.issueOtp,
  activateOtp: mocks.activateOtp,
  verifyOtp: mocks.verifyOtp,
}))
vi.mock('../../../../lib/auth/rate-limit', () => ({
  consumeRateLimit: mocks.consumeRateLimit,
  consumeRateLimits: mocks.consumeRateLimits,
  getClientIp: mocks.getClientIp,
  getClientIpBucket: mocks.getClientIpBucket,
}))
vi.mock('../../../../lib/auth/turnstile', () => ({ verifyTurnstile: mocks.verifyTurnstile }))
vi.mock('../../../../lib/auth/mailer', () => ({
  sendOtpEmail: mocks.sendOtpEmail,
  sendRegistrationAttemptAlert: mocks.sendRegistrationAttemptAlert,
}))
vi.mock('next/headers', () => ({ cookies: vi.fn(async () => mocks.cookieJar) }))

import { POST as registerStage1 } from './stage-1/route'
import { POST as verifyEmail } from './verify-email/route'
import { POST as updatePersonalKyc } from './kyc/personal/route'
import { POST as updateBusinessKyc } from './kyc/business/route'
import { POST as updateBankingKyc } from './kyc/banking/route'
import { POST as completeRegistration } from './complete/route'
import { POST as resendOtp } from '../otp/resend/route'

const validSession = {
  session: { id: 'session-1', userId: '11111111-1111-4111-8111-111111111111' },
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'person@example.com',
    country: 'US',
    emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
    onboardedAt: null,
    onboardingStep: 'STAGE_1_COMPLETE',
  },
  merchant: null,
}

function post(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request('https://blew.test/api', {
    method: 'POST',
    headers: {
      Origin: 'https://blew.test',
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
  })
}

function encodeBase58(bytes: Uint8Array): string {
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  let value = BigInt(0)
  for (const byte of bytes) value = value * BigInt(256) + BigInt(byte)
  let encoded = ''
  while (value > BigInt(0)) {
    const remainder = Number(value % BigInt(58))
    encoded = alphabet[remainder] + encoded
    value /= BigInt(58)
  }
  let leadingZeroes = 0
  while (leadingZeroes < bytes.length && bytes[leadingZeroes] === 0) leadingZeroes += 1
  return '1'.repeat(leadingZeroes) + (encoded || (leadingZeroes === 0 ? '1' : ''))
}

beforeEach(() => {
  vi.clearAllMocks()
  process.env.APP_URL = 'https://blew.test'
  mocks.db.$transaction.mockImplementation(async (operation: (tx: typeof mocks.db) => unknown) => operation(mocks.db))
  mocks.db.$queryRaw.mockResolvedValue([])
  mocks.db.user.findUnique.mockResolvedValue(null)
  mocks.db.user.create.mockResolvedValue({ id: validSession.user.id })
  mocks.db.user.update.mockResolvedValue({})
  mocks.db.user.updateMany.mockResolvedValue({ count: 1 })
  mocks.db.otpChallenge.findFirst.mockResolvedValue({ id: '22222222-2222-4222-8222-222222222222' })
  mocks.db.merchant.upsert.mockResolvedValue({})
  mocks.db.merchant.findUnique.mockResolvedValue(null)
  mocks.db.merchant.update.mockResolvedValue({})
  mocks.db.apiKey.create.mockResolvedValue({})
  mocks.hashPassword.mockResolvedValue('argon2-hash')
  mocks.generateSessionToken.mockReturnValue('decoy-session-token')
  mocks.generateApiKey.mockReturnValue({ raw: 'mk_live_' + 'a'.repeat(64), prefix: 'mk_live_aaaaaaaa', hash: 'b'.repeat(64) })
  mocks.encryptJson.mockReturnValue('encrypted-payout')
  mocks.verifyTicket.mockReturnValue(null)
  mocks.createSession.mockResolvedValue({ id: 'session-1' })
  mocks.setSessionCookie.mockResolvedValue(undefined)
  mocks.requireSession.mockResolvedValue(validSession)
  mocks.rotateSession.mockResolvedValue({ id: 'rotated-session' })
  mocks.issueOtp.mockResolvedValue({
    challengeId: '22222222-2222-4222-8222-222222222222',
    code: '123456',
    expiresAt: new Date(),
    createdAt: new Date(),
  })
  mocks.activateOtp.mockResolvedValue(undefined)
  mocks.verifyOtp.mockResolvedValue({ userId: validSession.user.id, purpose: 'REGISTER_VERIFY' })
  mocks.consumeRateLimit.mockResolvedValue({ allowed: true, retryAfter: 0 })
  mocks.consumeRateLimits.mockResolvedValue({ allowed: true, retryAfter: 0 })
  mocks.getClientIp.mockReturnValue('198.51.100.20')
  mocks.getClientIpBucket.mockReturnValue('198.51.100.20')
  mocks.verifyTurnstile.mockResolvedValue(true)
  mocks.sendOtpEmail.mockResolvedValue(undefined)
  mocks.sendRegistrationAttemptAlert.mockResolvedValue(undefined)
  mocks.cookieJar.get.mockReturnValue(undefined)
})

describe('Stage 3 registration routes', () => {
  it('returns an identical registration response for new and existing emails', async () => {
    mocks.db.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: validSession.user.id })

    const body = { email: 'person@example.com', password: 'Long-Phrase-938!Blue', country: 'US', turnstileToken: 'valid-token' }
    const newResponse = await registerStage1(post(body))
    const newResult = await newResponse.json()
    const existingResponse = await registerStage1(post(body))
    const existingResult = await existingResponse.json()

    expect(newResponse.status).toBe(200)
    expect(existingResponse.status).toBe(200)
    expect(existingResult).toEqual(newResult)
    expect(newResult).toEqual({ status: 'verify_email' })
    expect(newResponse.headers.get('cache-control')).toBe('no-store')
    expect(mocks.hashPassword).toHaveBeenCalledTimes(2)
    expect(mocks.setSessionCookie).toHaveBeenCalledWith('decoy-session-token')
    expect(mocks.sendRegistrationAttemptAlert).toHaveBeenCalledWith('person@example.com')
    expect(mocks.activateOtp).toHaveBeenCalledWith(
      validSession.user.id,
      'REGISTER_VERIFY',
      '22222222-2222-4222-8222-222222222222',
      expect.any(Date),
    )
  })

  it('keeps registration responses generic when the initial OTP email fails', async () => {
    const logError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    mocks.sendOtpEmail.mockRejectedValueOnce(new Error('provider unavailable'))

    const response = await registerStage1(post({
      email: 'person@example.com',
      password: 'Long-Phrase-938!Blue',
      country: 'US',
      turnstileToken: 'valid-token',
    }))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'verify_email' })
    expect(mocks.activateOtp).not.toHaveBeenCalled()
    expect(logError).toHaveBeenCalledWith('[Registration OTP] Initial email delivery failed.')
    logError.mockRestore()
  })

  it('verifies a registration OTP and rotates the restricted session', async () => {
    mocks.requireSession.mockResolvedValue({ ...validSession, user: { ...validSession.user, emailVerifiedAt: null } })

    const response = await verifyEmail(post({ code: '123456' }))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ onboardingStep: 'STAGE_1_COMPLETE' })
    expect(mocks.verifyOtp).toHaveBeenCalledWith('22222222-2222-4222-8222-222222222222', '123456')
    expect(mocks.db.user.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ emailVerifiedAt: null }) }))
    expect(mocks.rotateSession).toHaveBeenCalledWith(validSession.session)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it('rejects personal KYC with a phone number from another country', async () => {
    const response = await updatePersonalKyc(post({
      fullName: 'Person Example',
      residentialAddress: { street: '1 Main Street', city: 'Austin', state: 'TX', postalCode: '78701', country: 'US' },
      mobile: '+442079460018',
    }))

    expect(response.status).toBe(400)
    expect(mocks.db.$transaction).not.toHaveBeenCalled()
  })

  it('saves personal KYC and advances the onboarding step', async () => {
    mocks.db.user.findUnique.mockResolvedValue({
      emailVerifiedAt: validSession.user.emailVerifiedAt,
      onboardedAt: null,
      onboardingStep: 'STAGE_1_COMPLETE',
    })

    const response = await updatePersonalKyc(post({
      fullName: 'Person Example',
      residentialAddress: { street: '1 Main Street', city: 'Austin', state: 'TX', postalCode: '78701', country: 'US' },
      mobile: '+14155552671',
    }))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ onboardingStep: 'KYC_PERSONAL' })
    expect(mocks.db.merchant.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ fullName: 'Person Example', mobile: '+14155552671' }),
    }))
  })

  it('rejects unauthenticated personal KYC mutations', async () => {
    mocks.requireSession.mockRejectedValue(new Error('no session'))

    const response = await updatePersonalKyc(post({}))

    expect(response.status).toBe(401)
    expect(mocks.db.$transaction).not.toHaveBeenCalled()
  })

  it('rejects business KYC when personal details have not been completed', async () => {
    mocks.db.user.findUnique.mockResolvedValue({
      emailVerifiedAt: validSession.user.emailVerifiedAt,
      onboardedAt: null,
      onboardingStep: 'STAGE_1_COMPLETE',
    })

    const response = await updateBusinessKyc(post({
      businessName: 'Example Co',
      businessCategory: 'Software',
      workDescription: 'Online payments.',
    }))

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({
      error: { code: 'ONBOARDING_STEP_INVALID', message: 'Complete the previous registration steps first.' },
    })
    expect(mocks.db.merchant.findUnique).not.toHaveBeenCalled()
  })

  it('saves business KYC after the personal step and advances progress', async () => {
    mocks.requireSession.mockResolvedValue({
      ...validSession,
      user: { ...validSession.user, onboardingStep: 'KYC_PERSONAL' },
    })
    mocks.db.user.findUnique.mockResolvedValue({
      emailVerifiedAt: validSession.user.emailVerifiedAt,
      onboardedAt: null,
      onboardingStep: 'KYC_PERSONAL',
    })
    mocks.db.merchant.findUnique.mockResolvedValue({
      fullName: 'Person Example',
      residentialAddress: { street: '1 Main Street', city: 'Austin', state: 'TX', postalCode: '78701', country: 'US' },
      mobile: '+14155552671',
    })

    const response = await updateBusinessKyc(post({
      businessName: 'Example Co',
      businessCategory: 'Software',
      workDescription: 'Online payments.',
    }))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ onboardingStep: 'KYC_BUSINESS' })
    expect(mocks.db.merchant.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ businessName: 'Example Co' }),
    }))
  })

  it('rejects banking KYC when business details are incomplete', async () => {
    mocks.requireSession.mockResolvedValue({
      ...validSession,
      user: { ...validSession.user, onboardingStep: 'KYC_PERSONAL' },
    })
    mocks.db.user.findUnique.mockResolvedValue({
      emailVerifiedAt: validSession.user.emailVerifiedAt,
      onboardedAt: null,
      onboardingStep: 'KYC_PERSONAL',
    })

    const response = await updateBankingKyc(post({
      payoutType: 'BANK',
      accountHolder: 'Person Example',
      accountNumber: '123456789',
      routingCode: '021000021',
    }))

    expect(response.status).toBe(409)
    expect(mocks.encryptJson).not.toHaveBeenCalled()
  })

  it('encrypts bank payout details and leaves manual review pending', async () => {
    mocks.requireSession.mockResolvedValue({
      ...validSession,
      user: { ...validSession.user, onboardingStep: 'KYC_BUSINESS' },
    })
    mocks.db.user.findUnique.mockResolvedValue({
      emailVerifiedAt: validSession.user.emailVerifiedAt,
      onboardedAt: null,
      onboardingStep: 'KYC_BUSINESS',
    })
    mocks.db.merchant.findUnique.mockResolvedValue({
      fullName: 'Person Example',
      residentialAddress: { street: '1 Main Street', city: 'Austin', state: 'TX', postalCode: '78701', country: 'US' },
      mobile: '+14155552671',
      businessName: 'Example Co',
      businessCategory: 'Software',
      workDescription: 'Online payments.',
    })

    const response = await updateBankingKyc(post({
      payoutType: 'BANK',
      accountHolder: 'Person Example',
      accountNumber: '123456789',
      routingCode: '021000021',
    }))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ onboardingStep: 'KYC_BANKING' })
    expect(mocks.encryptJson).toHaveBeenCalledWith(expect.objectContaining({
      type: 'BANK',
      accountNumber: '123456789',
      verificationStatus: 'PENDING_MANUAL',
    }))
    expect(mocks.db.merchant.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ payoutAccountDetails: 'encrypted-payout', kycStatus: 'PENDING' }),
    }))
  })

  it('retries the banking transaction once after a transient database connection close', async () => {
    mocks.requireSession.mockResolvedValue({
      ...validSession,
      user: { ...validSession.user, onboardingStep: 'KYC_BUSINESS' },
    })
    mocks.db.user.findUnique.mockResolvedValue({
      emailVerifiedAt: validSession.user.emailVerifiedAt,
      onboardedAt: null,
      onboardingStep: 'KYC_BUSINESS',
    })
    mocks.db.merchant.findUnique.mockResolvedValue({
      fullName: 'Person Example',
      residentialAddress: { street: '1 Main Street', city: 'Austin', state: 'TX', postalCode: '78701', country: 'US' },
      mobile: '+14155552671',
      businessName: 'Example Co',
      businessCategory: 'Software',
      workDescription: 'Online payments.',
    })
    mocks.db.$transaction.mockRejectedValueOnce(Object.assign(
      new Error('Server has closed the connection.'),
      { code: 'P1017' },
    ))

    const response = await updateBankingKyc(post({
      payoutType: 'BANK',
      accountHolder: 'Person Example',
      accountNumber: '123456789',
      routingCode: '021000021',
    }))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ onboardingStep: 'KYC_BANKING' })
    expect(mocks.db.$transaction).toHaveBeenCalledTimes(2)
  })

  it('encrypts a valid wallet address for manual review during onboarding', async () => {
    mocks.requireSession.mockResolvedValue({
      ...validSession,
      user: { ...validSession.user, onboardingStep: 'KYC_BUSINESS' },
    })
    mocks.db.user.findUnique.mockResolvedValue({
      emailVerifiedAt: validSession.user.emailVerifiedAt,
      onboardedAt: null,
      onboardingStep: 'KYC_BUSINESS',
    })
    mocks.db.merchant.findUnique.mockResolvedValue({
      fullName: 'Person Example',
      residentialAddress: { street: '1 Main Street', city: 'Austin', state: 'TX', postalCode: '78701', country: 'US' },
      mobile: '+14155552671',
      businessName: 'Example Co',
      businessCategory: 'Software',
      workDescription: 'Online payments.',
    })
    const address = '11111111111111111111111111111111'

    const response = await updateBankingKyc(post({ payoutType: 'SOLANA_WALLET', address }))

    expect(response.status).toBe(200)
    expect(mocks.encryptJson).toHaveBeenCalledWith(expect.objectContaining({
      type: 'SOLANA_WALLET',
      address,
      verificationStatus: 'PENDING_MANUAL',
    }))
    expect(mocks.db.merchant.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ payoutAccountDetails: 'encrypted-payout', kycStatus: 'PENDING' }),
    }))
  })

  it('rejects a malformed wallet address before opening a database transaction', async () => {
    const response = await updateBankingKyc(post({
      payoutType: 'SOLANA_WALLET',
      address: '1'.repeat(33),
    }))

    expect(response.status).toBe(400)
    expect(mocks.db.$transaction).not.toHaveBeenCalled()
    expect(mocks.encryptJson).not.toHaveBeenCalled()
  })

  it('verifies a signed Solana wallet ownership message', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('ed25519')
    const publicKeyDer = publicKey.export({ format: 'der', type: 'spki' })
    const address = encodeBase58(publicKeyDer.subarray(publicKeyDer.length - 32))
    const issued = new Date(Date.now() - 1_000).toISOString()
    const message = `Blew payout wallet verification\nAccount: ${validSession.user.id}\nWallet: ${address}\nIssued: ${issued}`
    const signature = encodeBase58(sign(null, Buffer.from(message, 'utf8'), privateKey))

    mocks.requireSession.mockResolvedValue({
      ...validSession,
      user: { ...validSession.user, onboardingStep: 'KYC_BUSINESS' },
    })
    mocks.db.user.findUnique.mockResolvedValue({
      emailVerifiedAt: validSession.user.emailVerifiedAt,
      onboardedAt: null,
      onboardingStep: 'KYC_BUSINESS',
    })
    mocks.db.merchant.findUnique.mockResolvedValue({
      fullName: 'Person Example',
      residentialAddress: { street: '1 Main Street', city: 'Austin', state: 'TX', postalCode: '78701', country: 'US' },
      mobile: '+14155552671',
      businessName: 'Example Co',
      businessCategory: 'Software',
      workDescription: 'Online payments.',
    })

    const response = await updateBankingKyc(post({
      payoutType: 'SOLANA_WALLET',
      address,
      proof: { message, signature },
    }))

    expect(response.status).toBe(200)
    expect(mocks.encryptJson).toHaveBeenCalledWith(expect.objectContaining({
      type: 'SOLANA_WALLET',
      address,
      verificationStatus: 'VERIFIED',
    }))
    expect(mocks.db.merchant.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ kycStatus: 'VERIFIED' }),
    }))
  })

  it('returns a live key only once when completing registration', async () => {
    let completed = false
    const merchant = {
      id: 'merchant-1',
      fullName: 'Person Example',
      residentialAddress: { street: '1 Main Street', city: 'Austin', state: 'TX', postalCode: '78701', country: 'US' },
      mobile: '+15125550123',
      businessName: 'Example Co',
      businessCategory: 'Software',
      workDescription: 'Online payments.',
      payoutAccountDetails: 'encrypted-payout',
    }
    mocks.db.user.findUnique.mockImplementation(async () => ({
      id: validSession.user.id,
      emailVerifiedAt: validSession.user.emailVerifiedAt,
      onboardedAt: completed ? new Date() : null,
      onboardingStep: completed ? 'COMPLETED' : 'KYC_BANKING',
      merchant,
    }))
    mocks.db.user.update.mockImplementation(async () => {
      completed = true
      return {}
    })

    const first = await completeRegistration(post({}))
    const firstBody = await first.json()
    const second = await completeRegistration(post({}))

    expect(first.status).toBe(200)
    expect(firstBody).toEqual({ apiKey: 'mk_live_' + 'a'.repeat(64), prefix: 'mk_live_aaaaaaaa' })
    expect(second.status).toBe(409)
    expect(await second.json()).toMatchObject({ error: { code: 'REGISTRATION_ALREADY_COMPLETE' } })
    expect(mocks.db.apiKey.create).toHaveBeenCalledTimes(1)
    expect(first.headers.get('cache-control')).toBe('no-store')
  })

  it('keeps resend responses generic for an unknown login challenge', async () => {
    mocks.db.user.findUnique.mockResolvedValue(null)

    const response = await resendOtp(post({ purpose: 'LOGIN' }))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ cooldownSeconds: 60 })
    expect(mocks.issueOtp).not.toHaveBeenCalled()
    expect(mocks.sendOtpEmail).not.toHaveBeenCalled()
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it('activates a registration code only after the email send succeeds', async () => {
    mocks.requireSession.mockResolvedValue({
      ...validSession,
      user: { ...validSession.user, emailVerifiedAt: null },
    })

    const response = await resendOtp(post({ purpose: 'REGISTER_VERIFY' }))

    expect(response.status).toBe(200)
    expect(mocks.issueOtp).toHaveBeenCalledWith(
      validSession.user.id,
      'REGISTER_VERIFY',
      expect.any(Date),
      { deferActivation: true },
    )
    expect(mocks.sendOtpEmail).toHaveBeenCalledWith('person@example.com', '123456')
    expect(mocks.activateOtp).toHaveBeenCalledWith(
      validSession.user.id,
      'REGISTER_VERIFY',
      '22222222-2222-4222-8222-222222222222',
      expect.any(Date),
    )
  })

  it('reports registration email failure without activating the replacement code', async () => {
    const logError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    mocks.requireSession.mockResolvedValue({
      ...validSession,
      user: { ...validSession.user, emailVerifiedAt: null },
    })
    mocks.sendOtpEmail.mockRejectedValue(new Error('provider unavailable'))

    const response = await resendOtp(post({ purpose: 'REGISTER_VERIFY' }))

    expect(response.status).toBe(503)
    expect(await response.json()).toMatchObject({
      error: { code: 'EMAIL_DELIVERY_UNAVAILABLE' },
    })
    expect(response.headers.get('retry-after')).toBe('60')
    expect(mocks.activateOtp).not.toHaveBeenCalled()
    expect(logError).toHaveBeenCalledWith('[Registration OTP] Resend email delivery failed.')
    logError.mockRestore()
  })
})
