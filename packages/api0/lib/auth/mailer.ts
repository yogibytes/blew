import { normalizeEmail } from './email-normalize'

const RESEND_API_URL = 'https://api.resend.com/emails'
const EMAIL_TIMEOUT_MS = 5_000

type EmailMessage = {
  to: string
  subject: string
  text: string
  html: string
  developmentOtp?: string
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }
    return entities[character]
  })
}

function safeText(value: string): string {
  return escapeHtml(value.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 512))
}

async function sendEmail(message: EmailMessage): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    if (process.env.NODE_ENV === 'development') {
      if (message.developmentOtp) console.info(`[Blew development OTP] ${message.developmentOtp}`)
      else console.info('[Blew development email suppressed]')
      return
    }
    throw new Error('Email delivery is unavailable.')
  }

  const from = process.env.MAIL_FROM
  if (!from) throw new Error('Email delivery is unavailable.')

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), EMAIL_TIMEOUT_MS)
  try {
    const response = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
      signal: controller.signal,
    })
    if (!response.ok) throw new Error('Email delivery failed.')
  } catch {
    throw new Error('Email delivery failed.')
  } finally {
    clearTimeout(timeout)
  }
}

export async function sendOtpEmail(to: string, code: string): Promise<void> {
  if (!/^\d{6}$/.test(code)) throw new TypeError('OTP email code is invalid.')
  const email = normalizeEmail(to)
  try {
    await sendEmail({
      to: email,
      subject: 'Your Blew verification code',
      text: `Your Blew verification code is ${safeText(code)}. It expires in 10 minutes.`,
      html: `<p>Your Blew verification code is <strong>${escapeHtml(code)}</strong>.</p><p>It expires in 10 minutes.</p>`,
      developmentOtp: code,
    })
  } catch (cause) {
    if (process.env.NODE_ENV !== 'development') throw cause
    console.info(`[Blew development OTP] ${code}`)
  }
}

export async function sendNewDeviceLoginAlert(input: {
  to: string
  userAgent: string
  ipAddress: string
}): Promise<void> {
  const email = normalizeEmail(input.to)
  const userAgent = safeText(input.userAgent || 'Unknown device')
  const ipAddress = safeText(input.ipAddress || 'Unknown IP')
  await sendEmail({
    to: email,
    subject: 'New sign-in to your Blew account',
    text: `A new sign-in was detected. Device: ${userAgent}. IP address: ${ipAddress}. If this was not you, secure your account.`,
    html: `<p>A new sign-in was detected.</p><p>Device: ${userAgent}</p><p>IP address: ${ipAddress}</p><p>If this was not you, secure your account.</p>`,
  })
}

export async function sendPayoutChangeAlert(input: {
  to: string
  effectiveAt: Date
  maskedDisplay: string
}): Promise<void> {
  if (!Number.isFinite(input.effectiveAt.getTime())) throw new TypeError('Payout effective date is invalid.')
  const email = normalizeEmail(input.to)
  const effectiveAt = safeText(input.effectiveAt.toISOString())
  const maskedDisplay = safeText(input.maskedDisplay)
  await sendEmail({
    to: email,
    subject: 'Payout details change requested',
    text: `A payout details change was requested (${maskedDisplay}). It will take effect at ${effectiveAt}. If you did not request this, contact support immediately.`,
    html: `<p>A payout details change was requested.</p><p>Account: ${maskedDisplay}</p><p>It will take effect at ${effectiveAt}.</p><p>If you did not request this, contact support immediately.</p>`,
  })
}

export async function sendRegistrationAttemptAlert(to: string): Promise<void> {
  const email = normalizeEmail(to)
  await sendEmail({
    to: email,
    subject: 'Registration attempt with your email address',
    text: 'Someone tried to register for Blew using this email address. If this was not you, no action is needed.',
    html: '<p>Someone tried to register for Blew using this email address.</p><p>If this was not you, no action is needed.</p>',
  })
}
