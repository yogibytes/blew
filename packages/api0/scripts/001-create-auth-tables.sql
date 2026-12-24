CREATE SCHEMA IF NOT EXISTS "public";

DO $$ BEGIN
  CREATE TYPE "OnboardingStep" AS ENUM ('STAGE_1_COMPLETE', 'KYC_PERSONAL', 'KYC_BUSINESS', 'KYC_BANKING', 'COMPLETED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "KycStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "OtpPurpose" AS ENUM ('LOGIN', 'REGISTER_VERIFY', 'STEP_UP_ACTION');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ApiKeyEnvironment" AS ENUM ('TEST', 'LIVE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "AuthMethod" AS ENUM ('EMAIL_OTP', 'API_KEY');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "User" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "email" VARCHAR(254) NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "country" CHAR(2) NOT NULL,
  "emailVerifiedAt" TIMESTAMP(3),
  "onboardingStep" "OnboardingStep" NOT NULL DEFAULT 'STAGE_1_COMPLETE',
  "onboardedAt" TIMESTAMP(3),
  "lockedUntil" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "User_email_key" ON "User"("email");

CREATE TABLE IF NOT EXISTS "Merchant" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "fullName" VARCHAR(160),
  "residentialAddress" JSONB,
  "mobile" VARCHAR(16),
  "businessName" VARCHAR(180),
  "businessCategory" VARCHAR(100),
  "workDescription" VARCHAR(2000),
  "payoutAccountDetails" TEXT,
  "pendingPayoutDetails" TEXT,
  "payoutChangeEffectiveAt" TIMESTAMP(3),
  "kycStatus" "KycStatus" NOT NULL DEFAULT 'PENDING',
  CONSTRAINT "Merchant_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Merchant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "Merchant_userId_key" ON "Merchant"("userId");

CREATE TABLE IF NOT EXISTS "OtpChallenge" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "purpose" "OtpPurpose" NOT NULL,
  "codeHash" CHAR(64) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OtpChallenge_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OtpChallenge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "OtpChallenge_userId_purpose_consumedAt_idx" ON "OtpChallenge"("userId", "purpose", "consumedAt");

CREATE TABLE IF NOT EXISTS "ApiKey" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "merchantId" UUID NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "prefix" VARCHAR(24) NOT NULL,
  "keyHash" CHAR(64) NOT NULL,
  "environment" "ApiKeyEnvironment" NOT NULL,
  "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "lastUsedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ApiKey_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ApiKey_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "ApiKey_keyHash_key" ON "ApiKey"("keyHash");
CREATE INDEX IF NOT EXISTS "ApiKey_merchantId_idx" ON "ApiKey"("merchantId");

CREATE TABLE IF NOT EXISTS "Session" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "tokenHash" CHAR(64) NOT NULL,
  "authMethod" "AuthMethod" NOT NULL,
  "userAgent" VARCHAR(512),
  "ipAddress" VARCHAR(45),
  "lastStepUpAt" TIMESTAMP(3),
  "lastActiveAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Session_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "Session_tokenHash_key" ON "Session"("tokenHash");
CREATE INDEX IF NOT EXISTS "Session_userId_idx" ON "Session"("userId");
CREATE INDEX IF NOT EXISTS "Session_expiresAt_idx" ON "Session"("expiresAt");
