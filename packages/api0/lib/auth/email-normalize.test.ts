import { describe, expect, it } from 'vitest'
import { DISPOSABLE_DOMAINS, isDisposableEmail, normalizeEmail } from './email-normalize'

describe('normalizeEmail', () => {
  it('trims, lowercases and strips a plus-tag from the local part', () => {
    expect(normalizeEmail('  Jane+Invoices@EXAMPLE.com  ')).toBe('jane@example.com')
  })

  it('applies Unicode NFKC normalization', () => {
    expect(normalizeEmail('Ｆｏｏ+tag@example.com')).toBe('foo@example.com')
  })

  it('converts internationalized domains to ASCII', () => {
    expect(normalizeEmail('User@bücher.de')).toBe('user@xn--bcher-kva.de')
  })

  it('rejects Unicode lookalikes in the local part', () => {
    expect(() => normalizeEmail('pаypal@example.com')).toThrow('Email address is invalid.')
  })

  it('rejects malformed local parts and domains', () => {
    for (const email of ['@example.com', 'a..b@example.com', '.name@example.com', 'name@-example.com', 'name@localhost']) {
      expect(() => normalizeEmail(email)).toThrow()
    }
  })

  it('blocks disposable domains and their subdomains', () => {
    expect(DISPOSABLE_DOMAINS).toContain('mailinator.com')
    expect(isDisposableEmail('person@sub.mailinator.com')).toBe(true)
    expect(() => normalizeEmail('person@mailinator.com')).toThrow('Disposable email addresses are not accepted.')
  })
})
