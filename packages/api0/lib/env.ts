import { z } from 'zod'

const isCanonical32ByteBase64 = (value: string) => {
  try {
    const decoded = Buffer.from(value, 'base64')
    return decoded.byteLength === 32 && decoded.toString('base64') === value
  } catch {
    return false
  }
}

const serverEnvSchema = z.object({
  DB_URL: z.string().url(),
  PEPPER_SECRET: z.string().min(32),
  DATA_ENCRYPTION_KEY: z.string().refine(isCanonical32ByteBase64),
  TURNSTILE_SECRET: z.string().min(1),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().min(1),
  RESEND_API_KEY: z.string().min(1),
  MAIL_FROM: z.string().trim().min(3).max(254),
  APP_URL: z.string().url(),
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
})

export type ServerEnv = z.infer<typeof serverEnvSchema>

const databaseUrlFromProcess = () =>
  process.env.DB_URL ?? process.env.POSTGRES_PRISMA_URL ?? process.env.DATABASE_URL

export function getDatabaseUrl(): string {
  const result = z.string().url().safeParse(databaseUrlFromProcess())
  if (!result.success) {
    throw new Error('Invalid server environment configuration: DB_URL is missing or invalid.')
  }
  return result.data
}

export function getPepperSecret(): string {
  const result = z.string().min(32).safeParse(process.env.PEPPER_SECRET)
  if (!result.success) {
    throw new Error('Invalid server environment configuration: PEPPER_SECRET must be at least 32 characters.')
  }
  return result.data
}

export function getEncryptionKey(): Buffer {
  const value = process.env.DATA_ENCRYPTION_KEY
  if (!value || !isCanonical32ByteBase64(value)) {
    throw new Error('Invalid server environment configuration: DATA_ENCRYPTION_KEY must be base64 for exactly 32 bytes.')
  }
  return Buffer.from(value, 'base64')
}

export function getServerEnv(): ServerEnv {
  const parsed = serverEnvSchema.safeParse({
    DB_URL: databaseUrlFromProcess(),
    PEPPER_SECRET: process.env.PEPPER_SECRET,
    DATA_ENCRYPTION_KEY: process.env.DATA_ENCRYPTION_KEY,
    TURNSTILE_SECRET: process.env.TURNSTILE_SECRET,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    MAIL_FROM: process.env.MAIL_FROM,
    APP_URL: process.env.APP_URL,
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
  })

  const issuePaths = parsed.success ? [] : parsed.error.issues.map((issue) => issue.path.join('.'))
  const inProduction = process.env.NODE_ENV === 'production'
  const hasRedisUrl = Boolean(process.env.UPSTASH_REDIS_REST_URL)
  const hasRedisToken = Boolean(process.env.UPSTASH_REDIS_REST_TOKEN)
  if (hasRedisUrl !== hasRedisToken) issuePaths.push('UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN')
  if (inProduction && !hasRedisUrl) issuePaths.push('UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN')

  if (!parsed.success || issuePaths.length > 0) {
    const uniquePaths = [...new Set(issuePaths)].join(', ')
    throw new Error(`Invalid server environment configuration: ${uniquePaths || 'unknown variable'}.`)
  }

  return parsed.data
}
