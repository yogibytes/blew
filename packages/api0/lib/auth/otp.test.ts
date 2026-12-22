import { beforeEach, describe, expect, it, vi } from 'vitest'
import { hmacHash } from './crypto'

const { dbMock, txMock } = vi.hoisted(() => {
  const otpChallenge = { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), updateMany: vi.fn() }
  const user = { updateMany: vi.fn() }
  const tx = {
    $queryRaw: vi.fn(),
    otpChallenge: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
    user: { updateMany: vi.fn() },
  }
  return {
    dbMock: { otpChallenge, user, $transaction: vi.fn() },
    txMock: tx,
  }
})

vi.mock('../db', () => ({ db: dbMock }))

import { OTP_COOLDOWN_MS, OTP_LIFETIME_MS, OTP_LOCKOUT_MS, OTP_MAX_ATTEMPTS, OtpCooldownError, OtpVerificationError, activateOtp, invalidateActiveOtp, issueOtp, verifyOtp } from './otp'

const USER_ID = '8d316004-8cc6-42d4-8f73-1cf43b531205'
const CHALLENGE_ID = 'a08e4c92-871c-4d04-aafc-8508f668acd2'
const OTP_CODE = '123456'
let current: Record<string, any> | null

function configureCurrentChallenge(input: Partial<Record<string, any>> = {}) {
  const now = new Date('2026-12-15T12:00:00.000Z')
  current = {
    id: CHALLENGE_ID,
    userId: USER_ID,
    purpose: 'LOGIN',
    codeHash: hmacHash(`${CHALLENGE_ID}:LOGIN:${OTP_CODE}`),
    attempts: 0,
    expiresAt: new Date(now.getTime() + OTP_LIFETIME_MS),
    consumedAt: null,
    createdAt: now,
    ...input,
  }

  dbMock.otpChallenge.findUnique.mockImplementation(async ({ where }: any) =>
    current && current.id === where.id ? { ...current } : null,
  )
  const updateChallenge = async ({ where, data }: any) => {
    if (!current || current.id !== where.id) return { count: 0 }
    if (where.consumedAt === null && current.consumedAt !== null) return { count: 0 }
    if (where.expiresAt?.gt && current.expiresAt.getTime() <= where.expiresAt.gt.getTime()) return { count: 0 }
    if (where.attempts?.lt !== undefined && current.attempts >= where.attempts.lt) return { count: 0 }
    if (where.attempts?.gte !== undefined && current.attempts < where.attempts.gte) return { count: 0 }
    if (data.attempts?.increment) current.attempts += data.attempts.increment
    if (data.consumedAt) current.consumedAt = data.consumedAt
    return { count: 1 }
  }
  dbMock.otpChallenge.updateMany.mockImplementation(updateChallenge)
  txMock.otpChallenge.updateMany.mockImplementation(updateChallenge)
  txMock.user.updateMany.mockResolvedValue({ count: 1 })
  dbMock.$transaction.mockImplementation(async (callback: (tx: typeof txMock) => unknown) => callback(txMock))
  return { now }
}

beforeEach(() => {
  vi.clearAllMocks()
  process.env.PEPPER_SECRET = 'unit-test-pepper-value-with-at-least-32-characters'
  txMock.$queryRaw.mockResolvedValue([{ id: USER_ID }])
  txMock.otpChallenge.findFirst.mockResolvedValue(null)
  txMock.otpChallenge.updateMany.mockResolvedValue({ count: 0 })
  txMock.otpChallenge.create.mockImplementation(async ({ data }: any) => data)
  txMock.user.updateMany.mockResolvedValue({ count: 1 })
  dbMock.user.updateMany.mockResolvedValue({ count: 1 })
  dbMock.$transaction.mockImplementation(async (callback: (tx: typeof txMock) => unknown) => callback(txMock))
})

describe('OTP lifecycle', () => {
  it('stores only an HMAC, expires in ten minutes and voids prior unconsumed challenges', async () => {
    const now = new Date('2026-12-15T12:00:00.000Z')
    const result = await issueOtp(USER_ID, 'LOGIN', now)
    const created = txMock.otpChallenge.create.mock.calls[0][0].data
    expect(created.codeHash).toBe(hmacHash(`${result.challengeId}:LOGIN:${result.code}`))
    expect(created).not.toHaveProperty('code')
    expect(created.expiresAt.getTime()).toBe(now.getTime() + OTP_LIFETIME_MS)
    expect(txMock.otpChallenge.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: USER_ID, purpose: 'LOGIN', consumedAt: null } }))
  })

  it('enforces the 60-second resend cooldown', async () => {
    const now = new Date('2026-12-15T12:00:00.000Z')
    txMock.otpChallenge.findFirst.mockResolvedValue({ createdAt: new Date(now.getTime() - OTP_COOLDOWN_MS + 9_000) })
    await expect(issueOtp(USER_ID, 'LOGIN', now)).rejects.toMatchObject({ name: 'OtpCooldownError', retryAfter: 9 })
    expect(txMock.otpChallenge.create).not.toHaveBeenCalled()
  })

  it('keeps the existing code active while a replacement email is pending', async () => {
    const now = new Date('2026-12-15T12:00:00.000Z')
    const result = await issueOtp(USER_ID, 'REGISTER_VERIFY', now, { deferActivation: true })
    const created = txMock.otpChallenge.create.mock.calls[0][0].data

    expect(created.id).toBe(result.challengeId)
    expect(created.consumedAt).toEqual(now)
    expect(txMock.otpChallenge.updateMany).not.toHaveBeenCalled()
    expect(txMock.otpChallenge.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: USER_ID, purpose: 'REGISTER_VERIFY', consumedAt: null }),
    }))
  })

  it('activates the replacement code and consumes older active codes atomically', async () => {
    const createdAt = new Date('2026-12-15T12:00:00.000Z')
    const activatedAt = new Date('2026-12-15T12:00:01.000Z')
    txMock.otpChallenge.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 1 })

    await activateOtp(USER_ID, 'REGISTER_VERIFY', CHALLENGE_ID, createdAt, activatedAt)

    expect(txMock.otpChallenge.updateMany).toHaveBeenNthCalledWith(1, {
      where: { userId: USER_ID, purpose: 'REGISTER_VERIFY', id: { not: CHALLENGE_ID }, consumedAt: null },
      data: { consumedAt: activatedAt },
    })
    expect(txMock.otpChallenge.updateMany).toHaveBeenNthCalledWith(2, {
      where: {
        id: CHALLENGE_ID,
        userId: USER_ID,
        purpose: 'REGISTER_VERIFY',
        consumedAt: createdAt,
        expiresAt: { gt: activatedAt },
      },
      data: { consumedAt: null },
    })
  })

  it('invalidates an undelivered active OTP for its account and purpose', async () => {
    const now = new Date('2026-12-15T12:00:00.000Z')

    await invalidateActiveOtp(CHALLENGE_ID, USER_ID, 'LOGIN', now)

    expect(dbMock.otpChallenge.updateMany).toHaveBeenCalledWith({
      where: { id: CHALLENGE_ID, userId: USER_ID, purpose: 'LOGIN', consumedAt: null },
      data: { consumedAt: now },
    })
  })

  it('allows exactly one success across twenty concurrent correct-code verifications', async () => {
    const { now } = configureCurrentChallenge()
    const results = await Promise.allSettled(Array.from({ length: 20 }, () => verifyOtp(CHALLENGE_ID, OTP_CODE, now)))
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    expect(current?.consumedAt).toEqual(now)
  })

  it('caps attempts at five, burns the challenge and locks the user for fifteen minutes', async () => {
    const { now } = configureCurrentChallenge()
    for (let attempt = 0; attempt < OTP_MAX_ATTEMPTS + 3; attempt += 1) {
      await expect(verifyOtp(CHALLENGE_ID, '000000', now)).rejects.toBeInstanceOf(OtpVerificationError)
    }
    expect(current?.attempts).toBe(OTP_MAX_ATTEMPTS)
    expect(current?.consumedAt).toEqual(now)
    expect(txMock.user.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: USER_ID, OR: [{ lockedUntil: null }, { lockedUntil: { lt: new Date(now.getTime() + OTP_LOCKOUT_MS) } }] },
      data: { lockedUntil: new Date(now.getTime() + OTP_LOCKOUT_MS) },
    }))
  })

  it('returns the same generic error for unknown, expired, consumed and incorrect codes', async () => {
    const now = new Date('2026-12-15T12:00:00.000Z')
    const scenarios: Array<() => Promise<unknown>> = [
      async () => { configureCurrentChallenge({ expiresAt: new Date(now.getTime() - 1) }); await verifyOtp(CHALLENGE_ID, '000000', now) },
      async () => { configureCurrentChallenge({ consumedAt: new Date(now.getTime() - 1) }); await verifyOtp(CHALLENGE_ID, '000000', now) },
      async () => { configureCurrentChallenge(); await verifyOtp(CHALLENGE_ID, '000000', now) },
      async () => { configureCurrentChallenge(); current = null; await verifyOtp(CHALLENGE_ID, '000000', now) },
    ]
    const errors = await Promise.all(scenarios.map(async (scenario) => {
      try { await scenario(); return null } catch (error) { return error }
    }))
    expect(errors.map((error) => ({ name: (error as Error).name, message: (error as Error).message }))).toEqual(
      Array.from({ length: 4 }, () => ({ name: 'OtpVerificationError', message: 'Invalid or expired code.' })),
    )
  })
})
