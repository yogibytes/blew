import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  sendNewDeviceLoginAlert,
  sendOtpEmail,
  sendPayoutChangeAlert,
  sendRegistrationAttemptAlert,
} from './mailer'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function configureResend() {
  vi.stubEnv('RESEND_API_KEY', 'test-resend-key')
  vi.stubEnv('MAIL_FROM', 'Blew <no-reply@example.com>')
  vi.stubEnv('NODE_ENV', 'test')
}

describe('Resend mailer', () => {
  it('sends OTP messages with only the OTP as a secret and rejects malformed codes', async () => {
    configureResend()
    const fetchMock: typeof fetch = vi.fn(async () => new Response('{}', { status: 200 })) as typeof fetch
    vi.stubGlobal('fetch', fetchMock)

    await sendOtpEmail('person@example.com', '012345')
    const request = (fetchMock as unknown as { mock: { calls: [string | URL | Request, RequestInit?][] } }).mock.calls[0][1]
    const body = JSON.parse(String(request?.body))
    expect(body.to).toEqual(['person@example.com'])
    expect(body.text).toContain('012345')
    await expect(sendOtpEmail('person@example.com', '12345')).rejects.toThrow('OTP email code is invalid.')
  })

  it('escapes dynamic device and payout fields in plain text and HTML', async () => {
    configureResend()
    const fetchMock: typeof fetch = vi.fn(async () => new Response('{}', { status: 200 })) as typeof fetch
    vi.stubGlobal('fetch', fetchMock)

    await sendNewDeviceLoginAlert({ to: 'person@example.com', userAgent: '<script>alert(1)</script>', ipAddress: '203.0.113.1' })
    await sendPayoutChangeAlert({ to: 'person@example.com', effectiveAt: new Date('2026-01-01T00:00:00.000Z'), maskedDisplay: '<img src=x>' })
    await sendRegistrationAttemptAlert('person@example.com')

    const calls = (fetchMock as unknown as { mock: { calls: [string | URL | Request, RequestInit?][] } }).mock.calls
    const device = JSON.parse(String(calls[0][1]?.body))
    const payout = JSON.parse(String(calls[1][1]?.body))
    expect(device.html).not.toContain('<script>')
    expect(device.html).toContain('&lt;script&gt;')
    expect(device.text).not.toContain('<script>')
    expect(payout.html).toContain('&lt;img src=x&gt;')
    expect(calls).toHaveLength(3)
  })

  it('uses development-only OTP console fallback when Resend is not configured', async () => {
    vi.stubEnv('RESEND_API_KEY', '')
    vi.stubEnv('NODE_ENV', 'development')
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await sendOtpEmail('person@example.com', '654321')
    expect(info).toHaveBeenCalledWith('[Blew development OTP] 654321')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('logs each OTP in development when email delivery succeeds', async () => {
    configureResend()
    vi.stubEnv('NODE_ENV', 'development')
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))

    await sendOtpEmail('person@example.com', '123456')
    await sendOtpEmail('person@example.com', '654321')

    expect(info).toHaveBeenNthCalledWith(1, '[Blew development OTP] 123456')
    expect(info).toHaveBeenNthCalledWith(2, '[Blew development OTP] 654321')
  })

  it('logs a development OTP when configured email delivery fails', async () => {
    configureResend()
    vi.stubEnv('NODE_ENV', 'development')
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 503 })))

    await expect(sendOtpEmail('person@example.com', '654321')).resolves.toBeUndefined()
    expect(info).toHaveBeenCalledWith('[Blew development OTP] 654321')
  })

  it('fails closed outside development when Resend is not configured', async () => {
    vi.stubEnv('RESEND_API_KEY', '')
    vi.stubEnv('NODE_ENV', 'production')
    await expect(sendRegistrationAttemptAlert('person@example.com')).rejects.toThrow('Email delivery is unavailable.')
  })
})
