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

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

function isValidSolanaAddress(address: string): boolean {
  if (address.length < 32 || address.length > 44) return false

  let decoded = BigInt(0)
  for (const character of address) {
    const digit = BASE58_ALPHABET.indexOf(character)
    if (digit < 0) return false
    decoded = decoded * BigInt(58) + BigInt(digit)
  }

  let decodedBytes = 0
  while (decoded > BigInt(0)) {
    decoded >>= BigInt(8)
    decodedBytes += 1
  }
  const leadingZeroes = /^1*/.exec(address)?.[0].length ?? 0
  return leadingZeroes + decodedBytes === 32
}

const walletAddressSchema = z.string().min(32).max(44).refine(isValidSolanaAddress, 'Enter a valid Solana wallet address.')
const walletProofSchema = z.object({
  message: z.string().min(1).max(500),
  signature: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{80,100}$/),
}).strict()

const walletPayoutSchema = z.object({
  payoutType: z.literal('SOLANA_WALLET'),
  address: walletAddressSchema,
  proof: walletProofSchema.optional(),
}).strict()

const verifiedWalletPayoutSchema = z.object({
  payoutType: z.literal('SOLANA_WALLET'),
  address: walletAddressSchema,
  proof: walletProofSchema,
}).strict()

const bankPayoutSchema = z.object({
  payoutType: z.literal('BANK'),
  accountHolder: z.string().trim().min(1).max(160),
  accountNumber: z.string().trim().min(1).max(64),
  routingCode: z.string().trim().min(1).max(32),
}).strict()

export const bankingKycSchema = z.discriminatedUnion('payoutType', [walletPayoutSchema, bankPayoutSchema])
export const payoutChangeSchema = z.discriminatedUnion('payoutType', [verifiedWalletPayoutSchema, bankPayoutSchema])

export type PersonalKycRequest = z.infer<ReturnType<typeof createPersonalKycSchema>>
export type BusinessKycRequest = z.infer<typeof businessKycSchema>
export type BankingKycRequest = z.infer<typeof bankingKycSchema>
