import { randomBytes, randomInt, createCipheriv, createDecipheriv, createHmac, timingSafeEqual } from 'node:crypto'
import { hash, verify } from '@node-rs/argon2'
import { getEncryptionKey, getPepperSecret } from '../env'

export const ARGON2ID_OPTIONS = {
  algorithm: 2 as const,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
} as const

const AES_GCM_IV_BYTES = 12
const MAX_TICKET_TTL_SECONDS = 600

export async function hashPassword(password: string): Promise<string> {
  return hash(password, { ...ARGON2ID_OPTIONS, salt: randomBytes(16) })
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password, ARGON2ID_OPTIONS)
  } catch {
    return false
  }
}

export function hmacHash(value: string): string {
  return createHmac('sha256', getPepperSecret()).update(value, 'utf8').digest('hex')
}

export function timingSafeEqualHex(left: string, right: string): boolean {
  if (!/^(?:[a-fA-F0-9]{2})+$/.test(left) || !/^(?:[a-fA-F0-9]{2})+$/.test(right)) return false
  const leftBytes = Buffer.from(left, 'hex')
  const rightBytes = Buffer.from(right, 'hex')
  return leftBytes.length === rightBytes.length && timingSafeEqual(leftBytes, rightBytes)
}

export function generateOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0')
}

export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url')
}

export type ApiKeyEnvironment = 'TEST' | 'LIVE'

export function generateApiKey(environment: ApiKeyEnvironment): { raw: string; prefix: string; hash: string } {
  const prefixName = environment === 'LIVE' ? 'mk_live_' : 'mk_test_'
  const raw = `${prefixName}${randomBytes(32).toString('hex')}`
  return { raw, prefix: `${prefixName}${raw.slice(prefixName.length, prefixName.length + 8)}`, hash: hmacHash(raw) }
}

export function encryptJson(value: unknown): string {
  const serialized = JSON.stringify(value)
  if (serialized === undefined) throw new TypeError('Value cannot be serialized as JSON.')

  const iv = randomBytes(AES_GCM_IV_BYTES)
  const cipher = createCipheriv('aes-256-gcm', getEncryptionKey(), iv)
  const ciphertext = Buffer.concat([cipher.update(serialized, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return ['v1', iv.toString('base64url'), tag.toString('base64url'), ciphertext.toString('base64url')].join('.')
}

export function decryptJson<T = unknown>(encrypted: string): T {
  const parts = encrypted.split('.')
  if (parts.length !== 4 || parts[0] !== 'v1') throw new Error('Encrypted data is invalid.')

  try {
    const iv = Buffer.from(parts[1], 'base64url')
    const tag = Buffer.from(parts[2], 'base64url')
    const ciphertext = Buffer.from(parts[3], 'base64url')
    if (iv.length !== AES_GCM_IV_BYTES || tag.length !== 16) throw new Error('Invalid encrypted data.')

    const decipher = createDecipheriv('aes-256-gcm', getEncryptionKey(), iv)
    decipher.setAuthTag(tag)
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
    return JSON.parse(plaintext) as T
  } catch {
    throw new Error('Encrypted data could not be verified.')
  }
}

export function signTicket<T extends Record<string, unknown>>(payload: T, expiresInSeconds = MAX_TICKET_TTL_SECONDS): string {
  if (!Number.isInteger(expiresInSeconds) || expiresInSeconds < 1 || expiresInSeconds > MAX_TICKET_TTL_SECONDS) {
    throw new RangeError('Ticket expiry must be between 1 and 600 seconds.')
  }
  const encodedPayload = Buffer.from(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + expiresInSeconds })).toString('base64url')
  const signature = createHmac('sha256', getPepperSecret()).update(`ticket:${encodedPayload}`, 'utf8').digest('hex')
  return `${encodedPayload}.${signature}`
}

export function verifyTicket<T extends Record<string, unknown> = Record<string, unknown>>(ticket: string): T | null {
  const parts = ticket.split('.')
  if (parts.length !== 2 || !/^(?:[a-fA-F0-9]{2})+$/.test(parts[1])) return null

  const expected = createHmac('sha256', getPepperSecret()).update(`ticket:${parts[0]}`, 'utf8').digest('hex')
  if (!timingSafeEqualHex(expected, parts[1])) return null

  try {
    const payload: unknown = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'))
    if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return null
    const exp = (payload as Record<string, unknown>).exp
    if (typeof exp !== 'number' || !Number.isInteger(exp) || exp <= Math.floor(Date.now() / 1000)) return null
    return payload as T
  } catch {
    return null
  }
}
