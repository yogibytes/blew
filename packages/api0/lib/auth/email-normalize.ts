// WHATWG URL applies IDNA domain-to-ASCII conversion in both browsers and Node.
function toAsciiDomain(domain: string): string {
  if (/[\s/@\\:?#\[\]%]/.test(domain)) return ''
  try {
    const parsed = new URL(`http://${domain}`)
    if (parsed.username || parsed.password || parsed.port || parsed.pathname !== '/') return ''
    return parsed.hostname
  } catch {
    return ''
  }
}

export const DISPOSABLE_DOMAINS = [
  '10minutemail.com',
  'dispostable.com',
  'guerrillamail.com',
  'mailinator.com',
  'tempmail.com',
  'trashmail.com',
  'yopmail.com',
] as const

export function isDisposableEmail(email: string): boolean {
  const domain = email.slice(email.lastIndexOf('@') + 1).toLowerCase()
  return DISPOSABLE_DOMAINS.some((disposable) => domain === disposable || domain.endsWith(`.${disposable}`))
}

export function normalizeEmail(input: string): string {
  if (typeof input !== 'string') throw new TypeError('Email address is invalid.')
  const normalized = input.normalize('NFKC').trim().toLowerCase()
  const separator = normalized.lastIndexOf('@')
  if (separator <= 0 || separator !== normalized.indexOf('@') || separator === normalized.length - 1) {
    throw new TypeError('Email address is invalid.')
  }

  const rawLocal = normalized.slice(0, separator)
  const local = rawLocal.split('+', 1)[0]
  const asciiDomain = toAsciiDomain(normalized.slice(separator + 1))
  if (!local || !asciiDomain || /[^\x00-\x7F]/.test(local) || /[^\x00-\x7F]/.test(asciiDomain)) {
    throw new TypeError('Email address is invalid.')
  }

  const localPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/
  const labels = asciiDomain.split('.')
  const validDomain = labels.length >= 2 && labels.every((label) =>
    label.length > 0 && label.length <= 63 && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label),
  )

  if (
    local.length > 64 ||
    !localPattern.test(local) ||
    local.startsWith('.') ||
    local.endsWith('.') ||
    local.includes('..') ||
    !validDomain ||
    `${local}@${asciiDomain}`.length > 254
  ) {
    throw new TypeError('Email address is invalid.')
  }

  const canonical = `${local}@${asciiDomain}`
  if (isDisposableEmail(canonical)) throw new TypeError('Disposable email addresses are not accepted.')
  return canonical
}
