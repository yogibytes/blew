import { describe, expect, it } from 'vitest'
import { businessKycSchema, bankingKycSchema, createPersonalKycSchema } from './kyc.schema'

const validPersonal = {
  fullName: 'Jane Merchant',
  residentialAddress: {
    street: '100 Market Street',
    city: 'San Francisco',
    state: 'CA',
    postalCode: '94105',
    country: 'US',
  },
  mobile: '+14155552671',
}

const validBanking = {
  payoutType: 'SOLANA_WALLET',
  address: '11111111111111111111111111111111',
  proof: {
    message: 'Blew payout wallet verification',
    signature: '1'.repeat(88),
  },
}

describe('KYC request schemas', () => {
  it('validates phone format and country against the registered country', () => {
    expect(createPersonalKycSchema('US').safeParse(validPersonal).success).toBe(true)
    expect(createPersonalKycSchema('US').safeParse({ ...validPersonal, mobile: '+442079460018' }).success).toBe(false)
    expect(createPersonalKycSchema('US').safeParse({
      ...validPersonal,
      residentialAddress: { ...validPersonal.residentialAddress, country: 'CA' },
    }).success).toBe(false)
  })

  it('validates business fields with size limits', () => {
    expect(businessKycSchema.safeParse({ businessName: 'Blew', businessCategory: 'Payments', workDescription: 'Digital payment processing.' }).success).toBe(true)
    expect(businessKycSchema.safeParse({ businessName: 'Blew', businessCategory: 'Payments', workDescription: 'x'.repeat(2001) }).success).toBe(false)
  })

  it('accepts both documented payout variants and rejects unknown payout types', () => {
    expect(bankingKycSchema.safeParse(validBanking).success).toBe(true)
    expect(bankingKycSchema.safeParse({ payoutType: 'BANK', accountHolder: 'Jane Merchant', accountNumber: '123456789', routingCode: '021000021' }).success).toBe(true)
    expect(bankingKycSchema.safeParse({ payoutType: 'CARD', number: '1234' }).success).toBe(false)
  })

  it('rejects unknown fields at both the request and nested-object levels', () => {
    expect(createPersonalKycSchema('US').safeParse({ ...validPersonal, extra: true }).success).toBe(false)
    expect(createPersonalKycSchema('US').safeParse({
      ...validPersonal,
      residentialAddress: { ...validPersonal.residentialAddress, line2: 'Suite 2' },
    }).success).toBe(false)
    expect(businessKycSchema.safeParse({ businessName: 'Blew', businessCategory: 'Payments', workDescription: 'x', extra: true }).success).toBe(false)
    expect(bankingKycSchema.safeParse({ ...validBanking, extra: true }).success).toBe(false)
    expect(bankingKycSchema.safeParse({
      ...validBanking,
      proof: { ...validBanking.proof, extra: true },
    }).success).toBe(false)
  })
})
