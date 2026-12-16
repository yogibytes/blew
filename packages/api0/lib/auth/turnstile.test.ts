import { afterEach, describe, expect, it, vi } from 'vitest'
import { TURNSTILE_TIMEOUT_MS, verifyTurnstile } from './turnstile'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('verifyTurnstile', () => {
  it('fails closed when no secret or usable token is configured', async () => {
    vi.stubEnv('TURNSTILE_SECRET', '')
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await expect(verifyTurnstile('token')).resolves.toBe(false)
    await expect(verifyTurnstile('')).resolves.toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('posts the secret, token and optional IP to Cloudflare and accepts only success', async () => {
    vi.stubEnv('TURNSTILE_SECRET', 'test-secret')
    const fetchMock = vi.fn(async (_url: string, _request: RequestInit) => new Response(JSON.stringify({ success: true }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(verifyTurnstile('challenge-token', '203.0.113.1')).resolves.toBe(true)
    const [url, request] = fetchMock.mock.calls[0]
    expect(url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify')
    expect(String(request.body)).toContain('secret=test-secret')
    expect(String(request.body)).toContain('response=challenge-token')
    expect(String(request.body)).toContain('remoteip=203.0.113.1')
    expect(request.signal).toBeInstanceOf(AbortSignal)
  })

  it('aborts provider verification after five seconds', async () => {
    vi.stubEnv('TURNSTILE_SECRET', 'test-secret')
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn(async (_url: string, options: RequestInit) => new Promise<Response>((_resolve, reject) => {
      options.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true })
    })))
    const result = verifyTurnstile('challenge-token')
    await vi.advanceTimersByTimeAsync(TURNSTILE_TIMEOUT_MS)
    await expect(result).resolves.toBe(false)
  })

  it('rejects provider failures and network errors', async () => {
    vi.stubEnv('TURNSTILE_SECRET', 'test-secret')
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success: false }), { status: 200 })))
    await expect(verifyTurnstile('challenge-token')).resolves.toBe(false)

    vi.stubGlobal('fetch', vi.fn(async (_url: string, options: RequestInit) => {
      options.signal?.throwIfAborted()
      throw new Error('network unavailable')
    }))
    await expect(verifyTurnstile('challenge-token')).resolves.toBe(false)
    expect(TURNSTILE_TIMEOUT_MS).toBe(5_000)
  })
})
