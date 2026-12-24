export const TURNSTILE_TIMEOUT_MS = 5_000
const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export async function verifyTurnstile(token: unknown, ip?: string | null): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET
  if (typeof token !== 'string' || token.length < 1 || token.length > 2_048 || !secret) return false

  const body = new URLSearchParams({ secret, response: token })
  if (ip && ip.length <= 64) body.set('remoteip', ip)

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), TURNSTILE_TIMEOUT_MS)
  try {
    const response = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: controller.signal,
    })
    if (!response.ok) return false
    const result: unknown = await response.json()
    return typeof result === 'object' && result !== null && 'success' in result && (result as { success?: unknown }).success === true
  } catch {
    return false
  } finally {
    clearTimeout(timeout)
  }
}
