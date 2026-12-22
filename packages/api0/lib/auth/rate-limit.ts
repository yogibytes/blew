import { createHash, randomUUID } from 'node:crypto'
import { isIP as isNodeIp } from 'node:net'
import { hmacHash } from './crypto'

export const RATE_LIMITS = {
  registerIp: { limit: 5, windowSeconds: 60 * 60 },
  registerEmail: { limit: 3, windowSeconds: 60 * 60 },
  loginCredentialsIp: { limit: 10, windowSeconds: 15 * 60 },
  loginCredentialsEmail: { limit: 5, windowSeconds: 15 * 60 },
  otpVerifyIp: { limit: 10, windowSeconds: 10 * 60 },
  otpResendEmailPerMinute: { limit: 1, windowSeconds: 60 },
  otpResendEmailPerHour: { limit: 5, windowSeconds: 60 * 60 },
  apiKeyLoginIp: { limit: 10, windowSeconds: 10 * 60 },
  stepUpUser: { limit: 5, windowSeconds: 10 * 60 },
  merchantRead: { limit: 120, windowSeconds: 60 },
  merchantMutation: { limit: 20, windowSeconds: 60 },
} as const

export type RateLimitName = keyof typeof RATE_LIMITS
export type RateLimitCheck = { name: RateLimitName; identifier: string }
export type RateLimitResult = { allowed: boolean; retryAfter: number }

type NormalizedCheck = RateLimitCheck & { key: string; limit: number; windowSeconds: number }

export interface RateLimitAdapter {
  consume(checks: NormalizedCheck[], now: number, requestId: string): Promise<RateLimitResult>
}

const normalizedChecks = (checks: RateLimitCheck[]): NormalizedCheck[] => {
  if (checks.length === 0) throw new TypeError('At least one rate-limit check is required.')

  const byKey = new Map<string, NormalizedCheck>()
  for (const check of checks) {
    const identifier = check.identifier.trim()
    if (!identifier || identifier.length > 512) throw new TypeError('Rate-limit identifier is invalid.')
    const limit = RATE_LIMITS[check.name]
    const value = `${check.name}:${identifier}`
    const digest = process.env.NODE_ENV === 'production'
      ? hmacHash(value)
      : createHash('sha256').update(value, 'utf8').digest('hex')
    const key = `blew:rl:${check.name}:${digest}`
    byKey.set(key, { ...check, identifier, key, ...limit })
  }
  return [...byKey.values()]
}

export class InMemoryRateLimitAdapter implements RateLimitAdapter {
  private readonly buckets = new Map<string, number[]>()

  async consume(checks: NormalizedCheck[], now: number, _requestId: string): Promise<RateLimitResult> {
    let retryAfter = 0
    const currentEntries = new Map<string, number[]>()

    for (const check of checks) {
      const windowStart = now - check.windowSeconds * 1000
      const active = (this.buckets.get(check.key) ?? []).filter((timestamp) => timestamp > windowStart)
      currentEntries.set(check.key, active)
      if (active.length >= check.limit) {
        const retry = Math.max(1, Math.ceil((active[0] + check.windowSeconds * 1000 - now) / 1000))
        retryAfter = Math.max(retryAfter, retry)
      }
    }

    if (retryAfter > 0) return { allowed: false, retryAfter }
    for (const check of checks) currentEntries.get(check.key)!.push(now)
    for (const [key, entries] of currentEntries) this.buckets.set(key, entries)
    return { allowed: true, retryAfter: 0 }
  }
}

const UPSTASH_SLIDING_WINDOW_SCRIPT = `
local now = tonumber(ARGV[1])
local requestId = ARGV[2]
local retryAfter = 0
for i, key in ipairs(KEYS) do
  local base = 3 + (i - 1) * 2
  local windowMs = tonumber(ARGV[base + 1]) * 1000
  local limit = tonumber(ARGV[base])
  redis.call('ZREMRANGEBYSCORE', key, '-inf', now - windowMs)
  local count = redis.call('ZCARD', key)
  if count >= limit then
    local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
    if oldest[2] then
      local wait = math.max(1, math.ceil((tonumber(oldest[2]) + windowMs - now) / 1000))
      retryAfter = math.max(retryAfter, wait)
    end
  end
end
if retryAfter > 0 then return {0, retryAfter} end
for i, key in ipairs(KEYS) do
  local base = 3 + (i - 1) * 2
  local windowSeconds = tonumber(ARGV[base + 1])
  redis.call('ZADD', key, now, requestId .. ':' .. i)
  redis.call('PEXPIRE', key, windowSeconds * 1000)
end
return {1, 0}
`

export class UpstashRateLimitAdapter implements RateLimitAdapter {
  constructor(
    private readonly url: string,
    private readonly token: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async consume(checks: NormalizedCheck[], now: number, requestId: string): Promise<RateLimitResult> {
    const url = this.url.replace(/\/+$/, '')
    const command = [
      'EVAL',
      UPSTASH_SLIDING_WINDOW_SCRIPT,
      String(checks.length),
      ...checks.map((check) => check.key),
      String(now),
      requestId,
      ...checks.flatMap((check) => [String(check.limit), String(check.windowSeconds)]),
    ]
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 2_000)

    try {
      const response = await this.fetcher(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(command),
        signal: controller.signal,
      })
      if (!response.ok) throw new Error('Rate-limit store request failed.')
      const payload: unknown = await response.json()
      const result = typeof payload === 'object' && payload !== null && 'result' in payload
        ? (payload as { result: unknown }).result
        : null
      if (!Array.isArray(result) || result.length !== 2) throw new Error('Rate-limit store response was invalid.')
      const allowed = Number(result[0]) === 1
      return { allowed, retryAfter: allowed ? 0 : Math.max(1, Number(result[1]) || 1) }
    } finally {
      clearTimeout(timeout)
    }
  }
}

function createProductionAdapter(): RateLimitAdapter | null {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN
  if (!url || !token) return null

  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null
  } catch {
    return null
  }

  return new UpstashRateLimitAdapter(url, token)
}

const developmentAdapter = new InMemoryRateLimitAdapter()

export async function consumeRateLimits(checks: RateLimitCheck[]): Promise<RateLimitResult> {
  let normalized: NormalizedCheck[]
  try {
    normalized = normalizedChecks(checks)
  } catch {
    return { allowed: false, retryAfter: 60 }
  }

  if (process.env.NODE_ENV !== 'production') {
    return developmentAdapter.consume(normalized, Date.now(), randomUUID())
  }

  const adapter = createProductionAdapter()
  if (!adapter) return { allowed: false, retryAfter: 60 }

  try {
    return await adapter.consume(normalized, Date.now(), randomUUID())
  } catch {
    return { allowed: false, retryAfter: 60 }
  }
}

export async function consumeRateLimit(name: RateLimitName, identifier: string): Promise<RateLimitResult> {
  return consumeRateLimits([{ name, identifier }])
}

export function getClientIp(headers: Pick<Headers, 'get'>): string | null {
  const firstForwarded = headers.get('x-forwarded-for')?.split(',', 1)[0]?.trim()
  const candidate = firstForwarded || headers.get('x-real-ip')?.trim() || ''
  const unscoped = candidate.split('%', 1)[0]
  return isNodeIp(unscoped) ? unscoped.toLowerCase() : null
}

function expandIpv6(address: string): string[] | null {
  let value = address.toLowerCase()
  if (value.includes('.')) {
    const lastColon = value.lastIndexOf(':')
    const ipv4 = value.slice(lastColon + 1)
    if (isNodeIp(ipv4) !== 4) return null
    const octets = ipv4.split('.').map(Number)
    const high = ((octets[0] << 8) | octets[1]).toString(16)
    const low = ((octets[2] << 8) | octets[3]).toString(16)
    value = `${value.slice(0, lastColon)}:${high}:${low}`
  }

  const halves = value.split('::')
  if (halves.length > 2) return null
  const left = halves[0] ? halves[0].split(':') : []
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : []
  const missing = 8 - left.length - right.length
  if ((halves.length === 1 && missing !== 0) || (halves.length === 2 && missing < 1)) return null
  const groups = halves.length === 1 ? left : [...left, ...Array(missing).fill('0'), ...right]
  return groups.length === 8 && groups.every((group) => /^[a-f0-9]{1,4}$/.test(group)) ? groups : null
}

export function reduceIpv6To64(address: string): string | null {
  const unscoped = address.split('%', 1)[0]
  if (isNodeIp(unscoped) !== 6) return null
  const groups = expandIpv6(unscoped)
  return groups ? `${groups.slice(0, 4).map((group) => group.padStart(4, '0')).join(':')}/64` : null
}

export function getClientIpBucket(headers: Pick<Headers, 'get'>): string | null {
  const ip = getClientIp(headers)
  if (!ip) return null
  return isNodeIp(ip) === 6 ? reduceIpv6To64(ip) : ip
}
