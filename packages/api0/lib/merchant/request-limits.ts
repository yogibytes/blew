import { consumeRateLimits, type RateLimitResult } from '@/lib/auth/rate-limit'

export async function consumeMerchantRequestLimits(input: {
  sessionId: string
  ipBucket: string
  mutation?: boolean
  sensitive?: boolean
  userId?: string
}): Promise<RateLimitResult> {
  const category = input.mutation ? 'merchantMutation' : 'merchantRead'
  const checks = [
    { name: category, identifier: input.sessionId },
    { name: category, identifier: input.ipBucket },
  ] as Array<{ name: 'merchantRead' | 'merchantMutation' | 'stepUpUser'; identifier: string }>
  if (input.sensitive && input.userId) checks.push({ name: 'stepUpUser', identifier: input.userId })
  return consumeRateLimits(checks)
}
