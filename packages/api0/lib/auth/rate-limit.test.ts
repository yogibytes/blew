import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  InMemoryRateLimitAdapter,
  RATE_LIMITS,
  consumeRateLimit,
  UpstashRateLimitAdapter,
  getClientIp,
  getClientIpBucket,
  reduceIpv6To64,
} from './rate-limit'

beforeEach(() => {
  process.env.PEPPER_SECRET = 'unit-test-pepper-value-with-at-least-32-characters'
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('rate-limit policies', () => {
  it('exports the required registration, login, OTP, key-login and step-up limits', () => {
    expect(RATE_LIMITS.registerIp).toEqual({ limit: 5, windowSeconds: 3600 })
    expect(RATE_LIMITS.registerEmail).toEqual({ limit: 3, windowSeconds: 3600 })
    expect(RATE_LIMITS.loginCredentialsIp).toEqual({ limit: 10, windowSeconds: 900 })
    expect(RATE_LIMITS.loginCredentialsEmail).toEqual({ limit: 5, windowSeconds: 900 })
    expect(RATE_LIMITS.otpVerifyIp).toEqual({ limit: 10, windowSeconds: 600 })
    expect(RATE_LIMITS.otpResendEmailPerMinute).toEqual({ limit: 1, windowSeconds: 60 })
    expect(RATE_LIMITS.otpResendEmailPerHour).toEqual({ limit: 5, windowSeconds: 3600 })
    expect(RATE_LIMITS.apiKeyLoginIp).toEqual({ limit: 10, windowSeconds: 600 })
    expect(RATE_LIMITS.stepUpUser).toEqual({ limit: 5, windowSeconds: 600 })
  })

  it('enforces sliding-window limits without exceeding the configured maximum', async () => {
    const adapter = new InMemoryRateLimitAdapter()
    const normalized = { name: 'registerIp' as const, identifier: '203.0.113.10', key: 'shared-key', ...RATE_LIMITS.registerIp }
    const isolated = new InMemoryRateLimitAdapter()
    for (let i = 0; i < RATE_LIMITS.registerIp.limit; i += 1) {
      await isolated.consume([normalized], 1_000 + i, `request-${i}`)
    }
    const blocked = await isolated.consume([normalized], 1_100, 'request-over-limit')
    expect(blocked.allowed).toBe(false)
    expect(blocked.retryAfter).toBeGreaterThan(0)
    expect((await isolated.consume([normalized], 3_602_000, 'after-window')).allowed).toBe(true)
  })

  it('uses only the first forwarded address and validates it', () => {
    expect(getClientIp(new Headers({ 'x-forwarded-for': '203.0.113.7, 198.51.100.1' }))).toBe('203.0.113.7')
    expect(getClientIp(new Headers({ 'x-forwarded-for': 'invalid, 198.51.100.1', 'x-real-ip': '192.0.2.1' }))).toBeNull()
    expect(getClientIp(new Headers({ 'x-real-ip': '192.0.2.8' }))).toBe('192.0.2.8')
  })

  it('reduces IPv6 addresses to their /64 network', () => {
    expect(reduceIpv6To64('2001:db8:abcd:12:3456::1')).toBe('2001:0db8:abcd:0012/64')
    expect(reduceIpv6To64('2001:db8:abcd:12:ffff::2')).toBe('2001:0db8:abcd:0012/64')
    expect(getClientIpBucket(new Headers({ 'x-forwarded-for': '2001:db8:abcd:12:3456::1, 2001:db8::2' }))).toBe('2001:0db8:abcd:0012/64')
    expect(reduceIpv6To64('192.0.2.1')).toBeNull()
  })

  it('fails closed in production without the connected Redis credentials', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '')
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '')
    vi.stubEnv('KV_REST_API_URL', '')
    vi.stubEnv('KV_REST_API_TOKEN', '')
    await expect(consumeRateLimit('registerIp', '203.0.113.20')).resolves.toEqual({ allowed: false, retryAfter: 60 })
  })

  it('keeps the in-memory development limiter usable without added secrets', async () => {
    vi.stubEnv('NODE_ENV', 'test')
    vi.stubEnv('PEPPER_SECRET', '')
    await expect(consumeRateLimit('registerIp', '203.0.113.21')).resolves.toEqual({ allowed: true, retryAfter: 0 })
  })

  it('calls Upstash atomically with a Lua sliding-window command', async () => {
    const fetcher = vi.fn(async (_input: Parameters<typeof fetch>[0], _init?: RequestInit) =>
      new Response(JSON.stringify({ result: [1, 0] }), { status: 200 }),
    )
    const adapter = new UpstashRateLimitAdapter('https://redis.example.test', 'test-token', fetcher as unknown as typeof fetch)
    const check = { name: 'loginCredentialsIp' as const, identifier: '203.0.113.4', key: 'hashed-key', ...RATE_LIMITS.loginCredentialsIp }
    await expect(adapter.consume([check], 1_000, 'request-1')).resolves.toEqual({ allowed: true, retryAfter: 0 })
    const [url, request] = fetcher.mock.calls[0]
    expect(url).toBe('https://redis.example.test')
    expect((request as RequestInit).headers).toMatchObject({ Authorization: 'Bearer test-token' })
    expect(JSON.parse(String((request as RequestInit).body))[0]).toBe('EVAL')
  })
})
