import { z } from 'zod'
import { getCountries, type CountryCode } from 'libphonenumber-js'
import { normalizeEmail } from '../auth/email-normalize'

export const countryCodes = getCountries() as [CountryCode, ...CountryCode[]]
export const countryCodeSchema = z.enum(countryCodes)

const normalizedEmailSchema = z.string().trim().min(3).max(254).transform((value, context) => {
  try {
    return normalizeEmail(value)
  } catch {
    context.addIssue({ code: 'custom', message: 'Enter a valid email address.' })
    return z.NEVER
  }
})

const passwordSchema = z.string().min(12).max(128)
const turnstileSchema = z.string().trim().min(1).max(2048)
const otpCodeSchema = z.string().regex(/^\d{6}$/, 'Code must contain exactly six digits.')

function rejectEmailLocalPartInPassword(
  data: { email: string; password: string },
  context: z.RefinementCtx,
) {
  const localPart = data.email.slice(0, data.email.indexOf('@')).split('+', 1)[0]
  if (localPart && data.password.toLowerCase().includes(localPart.toLowerCase())) {
    context.addIssue({ code: 'custom', path: ['password'], message: 'Password must not contain the email local part.' })
  }
}

export const registerStage1Schema = z.object({
  email: normalizedEmailSchema,
  password: passwordSchema,
  country: countryCodeSchema,
  turnstileToken: turnstileSchema,
}).strict().superRefine(rejectEmailLocalPartInPassword)

export const loginCredentialsSchema = z.object({
  email: normalizedEmailSchema,
  password: passwordSchema,
  turnstileToken: turnstileSchema,
}).strict().superRefine(rejectEmailLocalPartInPassword)

export const verifyEmailSchema = z.object({ code: otpCodeSchema }).strict()
export const loginVerifyOtpSchema = verifyEmailSchema
export const stepUpVerifySchema = verifyEmailSchema

export const otpResendSchema = z.object({
  purpose: z.enum(['LOGIN', 'REGISTER_VERIFY', 'STEP_UP_ACTION']),
  turnstileToken: turnstileSchema.optional(),
}).strict()

export const apiKeyLoginSchema = z.object({
  apiKey: z.string().regex(/^mk_(?:test|live)_[a-f0-9]{64}$/i),
  turnstileToken: turnstileSchema,
}).strict()

export const registerCompleteSchema = z.object({}).strict()
export const stepUpRequestSchema = z.object({}).strict()

export const createApiKeySchema = z.object({
  name: z.string().trim().min(1).max(80),
  environment: z.enum(['TEST', 'LIVE']),
  scopes: z.array(z.enum(['dashboard:read', 'payments:write'])).min(1).max(2).refine((scopes) => new Set(scopes).size === scopes.length),
}).strict()

export type RegisterStage1Input = z.input<typeof registerStage1Schema>
export type RegisterStage1Request = z.output<typeof registerStage1Schema>
export type LoginCredentialsRequest = z.output<typeof loginCredentialsSchema>
export type VerifyEmailRequest = z.infer<typeof verifyEmailSchema>
export type OtpResendRequest = z.infer<typeof otpResendSchema>
export type ApiKeyLoginRequest = z.infer<typeof apiKeyLoginSchema>
export type CreateApiKeyRequest = z.infer<typeof createApiKeySchema>
