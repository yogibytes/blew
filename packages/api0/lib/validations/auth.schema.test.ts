import { describe, expect, it } from 'vitest'
import {
  apiKeyLoginSchema,
  createApiKeySchema,
  countryCodes,
  loginCredentialsSchema,
  otpResendSchema,
  registerCompleteSchema,
  registerStage1Schema,
  stepUpRequestSchema,
  stepUpVerifySchema,
  verifyEmailSchema,
} from './auth.schema'

const validCredentials = {
  email: 'Jane+shop@example.com',
  password: 'long-and-random-secret-2026',
  turnstileToken: 'turnstile-test-token',
}

const validRegistration = {
  ...validCredentials,
  country: 'US',
}

describe('authentication request schemas', () => {
  it('exports ISO country codes and canonicalizes registration email', () => {
    expect(countryCodes).toContain('US')
    const parsed = registerStage1Schema.safeParse(validRegistration)
    expect(parsed.success).toBe(true)
    if (parsed.success) expect(parsed.data.email).toBe('jane@example.com')
  })

  it('enforces the password length and email-local-part rule', () => {
    expect(registerStage1Schema.safeParse({ ...validRegistration, password: 'short' }).success).toBe(false)
    expect(registerStage1Schema.safeParse({ ...validRegistration, password: 'Jane-is-in-this-passphrase' }).success).toBe(false)
  })

  it('rejects invalid registration countries and malformed emails', () => {
    expect(registerStage1Schema.safeParse({ ...validRegistration, country: 'ZZ' }).success).toBe(false)
    expect(loginCredentialsSchema.safeParse({ ...validCredentials, email: 'not-an-email' }).success).toBe(false)
  })

  it('requires exactly six OTP digits', () => {
    for (const code of ['12345', '1234567', '12a456', ' 12345']) {
      expect(verifyEmailSchema.safeParse({ code }).success).toBe(false)
    }
    expect(verifyEmailSchema.safeParse({ code: '012345' }).success).toBe(true)
    expect(stepUpVerifySchema.safeParse({ code: '012345' }).success).toBe(true)
  })

  it('validates API-key login format and supported scopes', () => {
    const apiKey = `mk_live_${'a'.repeat(64)}`
    expect(apiKeyLoginSchema.safeParse({ apiKey, turnstileToken: 'token' }).success).toBe(true)
    expect(apiKeyLoginSchema.safeParse({ apiKey: 'invalid', turnstileToken: 'token' }).success).toBe(false)
    expect(createApiKeySchema.safeParse({ name: 'Dashboard', environment: 'TEST', scopes: ['dashboard:read'] }).success).toBe(true)
    expect(createApiKeySchema.safeParse({ name: 'Dashboard', environment: 'LIVE', scopes: ['admin:*'] }).success).toBe(false)
  })

  it('rejects unknown root keys for every auth request schema', () => {
    const requests: Array<[string, { safeParse: (value: unknown) => { success: boolean } }, object]> = [
      ['registration', registerStage1Schema, validRegistration],
      ['login', loginCredentialsSchema, validCredentials],
      ['verify email', verifyEmailSchema, { code: '012345' }],
      ['resend OTP', otpResendSchema, { purpose: 'LOGIN' }],
      ['API-key login', apiKeyLoginSchema, { apiKey: `mk_test_${'b'.repeat(64)}`, turnstileToken: 'token' }],
      ['registration completion', registerCompleteSchema, {}],
      ['step-up request', stepUpRequestSchema, {}],
      ['step-up verification', stepUpVerifySchema, { code: '012345' }],
      ['API-key creation', createApiKeySchema, { name: 'Test', environment: 'TEST', scopes: ['dashboard:read'] }],
    ]

    for (const [name, schema, body] of requests) {
      expect(schema.safeParse({ ...body, extra: true }).success, name).toBe(false)
    }
  })
})
