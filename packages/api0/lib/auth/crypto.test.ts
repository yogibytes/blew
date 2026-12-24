import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  decryptJson,
  encryptJson,
  generateApiKey,
  generateOtp,
  generateSessionToken,
  hashPassword,
  hmacHash,
  signTicket,
  timingSafeEqualHex,
  verifyPassword,
  verifyTicket,
} from './crypto'

beforeEach(() => {
  process.env.PEPPER_SECRET = 'unit-test-pepper-value-with-at-least-32-characters'
  process.env.DATA_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64')
})

describe('password hashing', () => {
  it('hashes and verifies with Argon2id', async () => {
    const encoded = await hashPassword('A-strong-password-2026!')
    expect(encoded).toContain('$argon2id$')
    expect(await verifyPassword(encoded, 'A-strong-password-2026!')).toBe(true)
    expect(await verifyPassword(encoded, 'a different password')).toBe(false)
  }, 20_000)

  it('fails closed for malformed stored hashes', async () => {
    expect(await verifyPassword('not-a-hash', 'password')).toBe(false)
  })
})

describe('secret helpers', () => {
  it('generates six-digit OTPs including leading zeroes when selected', () => {
    const codes = Array.from({ length: 256 }, generateOtp)
    expect(codes.every((code) => /^\d{6}$/.test(code))).toBe(true)
    expect(new Set(codes).size).toBeGreaterThan(1)
  })

  it('creates random 32-byte base64url session tokens', () => {
    const first = generateSessionToken()
    const second = generateSessionToken()
    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(second).not.toBe(first)
  })

  it('uses deterministic keyed HMAC hashes', () => {
    const first = hmacHash('challenge-id:LOGIN:123456')
    expect(hmacHash('challenge-id:LOGIN:123456')).toBe(first)
    expect(first).toMatch(/^[a-f0-9]{64}$/)

    process.env.PEPPER_SECRET = 'a-different-unit-test-pepper-value-32-characters'
    expect(hmacHash('challenge-id:LOGIN:123456')).not.toBe(first)
  })

  it('compares hex safely, including different lengths and malformed values', () => {
    expect(timingSafeEqualHex('aabb', 'aabb')).toBe(true)
    expect(timingSafeEqualHex('aabb', 'aabc')).toBe(false)
    expect(timingSafeEqualHex('aabb', 'aa')).toBe(false)
    expect(timingSafeEqualHex('zz', 'zz')).toBe(false)
    expect(timingSafeEqualHex('', '')).toBe(false)
  })

  it.each([
    ['TEST', 'mk_test_'],
    ['LIVE', 'mk_live_'],
  ] as const)('generates a %s API key with a one-time raw secret', (environment, expectedPrefix) => {
    const result = generateApiKey(environment)
    expect(result.raw).toMatch(new RegExp(`^${expectedPrefix}[a-f0-9]{64}$`))
    expect(result.prefix).toBe(result.raw.slice(0, expectedPrefix.length + 8))
    expect(result.hash).toMatch(/^[a-f0-9]{64}$/)
    expect(result.hash).not.toBe(result.raw)
  })

  it('encrypts JSON with authenticated AES-256-GCM and rejects tampering', () => {
    const original = { account: '123456', details: ['private'] }
    const encrypted = encryptJson(original)
    expect(encrypted).toMatch(/^v1\./)
    expect(decryptJson<typeof original>(encrypted)).toEqual(original)

    const parts = encrypted.split('.')
    parts[3] = `${parts[3].slice(0, -1)}${parts[3].endsWith('A') ? 'B' : 'A'}`
    expect(() => decryptJson(parts.join('.'))).toThrow('Encrypted data could not be verified.')
  })

  it('signs expiring tickets and rejects tampered or expired tickets', () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'))
      const ticket = signTicket({ challengeId: 'challenge-1' }, 5)
      expect(verifyTicket<{ challengeId: string }>(ticket)).toMatchObject({ challengeId: 'challenge-1' })
      const lastCharacter = ticket.at(-1)
      expect(verifyTicket(`${ticket.slice(0, -1)}${lastCharacter === '0' ? '1' : '0'}`)).toBeNull()

      vi.advanceTimersByTime(6_000)
      expect(verifyTicket(ticket)).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })
})
