import { randomUUID } from 'node:crypto'
import type { OtpPurpose } from '@prisma/client'
import { db } from '../db'
import { generateOtp, hmacHash, timingSafeEqualHex } from './crypto'

export const OTP_LIFETIME_MS = 10 * 60 * 1_000
export const OTP_COOLDOWN_MS = 60 * 1_000
export const OTP_MAX_ATTEMPTS = 5
export const OTP_LOCKOUT_MS = 15 * 60 * 1_000
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export class OtpCooldownError extends Error {
  constructor(public readonly retryAfter: number) {
    super('Please wait before requesting another code.')
    this.name = 'OtpCooldownError'
  }
}

export class OtpVerificationError extends Error {
  constructor() {
    super('Invalid or expired code.')
    this.name = 'OtpVerificationError'
  }
}

type IssueOtpOptions = { deferActivation?: boolean }

export async function issueOtp(
  userId: string,
  purpose: OtpPurpose,
  now = new Date(),
  options: IssueOtpOptions = {},
): Promise<{ challengeId: string; code: string; expiresAt: Date; createdAt: Date }> {
  const challengeId = randomUUID()
  const code = generateOtp()
  const expiresAt = new Date(now.getTime() + OTP_LIFETIME_MS)
  const codeHash = hmacHash(`${challengeId}:${purpose}:${code}`)

  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`

    const cutoff = new Date(now.getTime() - OTP_COOLDOWN_MS)
    const recent = await tx.otpChallenge.findFirst({
      where: {
        userId,
        purpose,
        createdAt: { gt: cutoff },
        ...(options.deferActivation ? { consumedAt: null } : {}),
      },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    })
    if (recent) {
      const retryAfter = Math.max(1, Math.ceil((recent.createdAt.getTime() + OTP_COOLDOWN_MS - now.getTime()) / 1_000))
      throw new OtpCooldownError(retryAfter)
    }

    if (!options.deferActivation) {
      await tx.otpChallenge.updateMany({
        where: { userId, purpose, consumedAt: null },
        data: { consumedAt: now },
      })
    }
    await tx.otpChallenge.create({
      data: {
        id: challengeId,
        userId,
        purpose,
        codeHash,
        attempts: 0,
        expiresAt,
        createdAt: now,
        consumedAt: options.deferActivation ? now : null,
      },
    })
  })

  return { challengeId, code, expiresAt, createdAt: now }
}

export async function activateOtp(
  userId: string,
  purpose: OtpPurpose,
  challengeId: string,
  createdAt: Date,
  now = new Date(),
): Promise<void> {
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`
    await tx.otpChallenge.updateMany({
      where: { userId, purpose, id: { not: challengeId }, consumedAt: null },
      data: { consumedAt: now },
    })
    const activated = await tx.otpChallenge.updateMany({
      where: { id: challengeId, userId, purpose, consumedAt: createdAt, expiresAt: { gt: now } },
      data: { consumedAt: null },
    })
    if (activated.count !== 1) throw new Error('OTP challenge could not be activated.')
  })
}

export async function invalidateActiveOtp(challengeId: string, userId: string, purpose: OtpPurpose, now = new Date()): Promise<void> {
  await db.otpChallenge.updateMany({
    where: { id: challengeId, userId, purpose, consumedAt: null },
    data: { consumedAt: now },
  })
}

async function lockUserAfterFailures(userId: string, challengeId: string, now: Date): Promise<void> {
  const lockedUntil = new Date(now.getTime() + OTP_LOCKOUT_MS)
  await db.$transaction(async (tx) => {
    const burned = await tx.otpChallenge.updateMany({
      where: { id: challengeId, userId, consumedAt: null, attempts: { gte: OTP_MAX_ATTEMPTS } },
      data: { consumedAt: now },
    })
    if (burned.count !== 1) return
    await tx.user.updateMany({
      where: { id: userId, OR: [{ lockedUntil: null }, { lockedUntil: { lt: lockedUntil } }] },
      data: { lockedUntil },
    })
  })
}

export async function verifyOtp(
  challengeId: string,
  code: string,
  now = new Date(),
): Promise<{ userId: string; purpose: OtpPurpose }> {
  const wellFormedId = UUID_PATTERN.test(challengeId)
  const challenge = wellFormedId
    ? await db.otpChallenge.findUnique({ where: { id: challengeId } })
    : null
  const candidateHash = hmacHash(`${challengeId}:${challenge?.purpose ?? 'LOGIN'}:${code}`)
  const dummyHash = hmacHash(`${challengeId}:DUMMY:000000`)
  const storedHash = challenge?.codeHash ?? dummyHash
  const matches = timingSafeEqualHex(storedHash, candidateHash)
  timingSafeEqualHex(dummyHash, candidateHash)
  const codeMatches = challenge !== null && matches

  const update = wellFormedId
    ? await db.otpChallenge.updateMany({
        where: {
          id: challengeId,
          consumedAt: null,
          expiresAt: { gt: now },
          attempts: { lt: OTP_MAX_ATTEMPTS },
        },
        data: codeMatches ? { consumedAt: now } : { attempts: { increment: 1 } },
      })
    : { count: 0 }

  const latest = wellFormedId
    ? await db.otpChallenge.findUnique({ where: { id: challengeId }, select: { id: true, userId: true, purpose: true, attempts: true, consumedAt: true } })
    : null

  if (codeMatches && update.count === 1 && challenge) {
    return { userId: challenge.userId, purpose: challenge.purpose }
  }

  if (!codeMatches && update.count === 1 && latest && latest.attempts >= OTP_MAX_ATTEMPTS) {
    await lockUserAfterFailures(latest.userId, latest.id, now)
  }

  throw new OtpVerificationError()
}
