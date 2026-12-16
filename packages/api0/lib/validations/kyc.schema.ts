import { z } from 'zod'
import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js'
import { countryCodeSchema } from './auth.schema'

const residentialAddressSchema = z.object({
  street: z.string().trim().min(1).max(160),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().min(1).max(100),
  postalCode: z.string().trim().min(1).max(24),
  country: countryCodeSchema,
}).strict()

export function createPersonalKycSchema(registrationCountry: CountryCode) {
  return z.object({
    fullName: z.string().trim().min(1).max(160),
    residentialAddress: residentialAddressSchema,
    mobile: z.string().regex(/^\+[1-9]\d{1,14}$/),
  }).strict().superRefine((data, context) => {
    if (data.residentialAddress.country !== registrationCountry) {
      context.addIssue({ code: 'custom', path: ['residentialAddress', 'country'], message: 'Address country must match the registration country.' })
    }

    const phone = parsePhoneNumberFromString(data.mobile)
    if (!phone || phone.number !== data.mobile || !phone.isValid() || phone.country !== registrationCountry) {
      context.addIssue({ code: 'custom', path: ['mobile'], message: 'Enter a valid phone number for the registration country.' })
    }
  })
}

export const businessKycSchema = z.object({
  businessName: z.string().trim().min(1).max(180),
  businessCategory: z.string().trim().min(1).max(100),
  workDescription: z.string().trim().min(1).max(2000),
}).strict()

const walletPayoutSchema = z.object({
  payoutType: z.literal('SOLANA_WALLET'),
  address: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
  proof: z.object({
    message: z.string().min(1).max(500),
    signature: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{80,100}$/),
  }).strict(),
}).strict()

const bankPayoutSchema = z.object({
  payoutType: z.literal('BANK'),
  accountHolder: z.string().trim().min(1).max(160),
  accountNumber: z.string().trim().min(1).max(64),
  routingCode: z.string().trim().min(1).max(32),
}).strict()

export const bankingKycSchema = z.discriminatedUnion('payoutType', [walletPayoutSchema, bankPayoutSchema])
export const payoutChangeSchema = bankingKycSchema

export type PersonalKycRequest = z.infer<ReturnType<typeof createPersonalKycSchema>>
export type BusinessKycRequest = z.infer<typeof businessKycSchema>
export type BankingKycRequest = z.infer<typeof bankingKycSchema>
