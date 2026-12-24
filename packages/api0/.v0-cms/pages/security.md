---
title: Built so you do not have to trust us with your money
description: Blew never holds merchant funds. Payments are verified on-chain and secrets are minimised.
status: published
label: Security
subtitle: >-
  Blew never holds merchant funds. Everything else is designed around that: verify on-chain, minimise secrets, and leave a record.
primaryCtaLabel: Get started
primaryCtaHref: /register
sections:
  - heading: Principles
    layout: cards
    items:
      - title: Funds stay with you
        body: Payments settle directly to your wallet. Blew has no custody and no access to merchant private keys. Blew never asks for a seed phrase.
      - title: The chain is the source of truth
        body: >-
          A payment is marked paid only after Blew verifies the transaction on-chain: recipient, amount, token, reference and commitment level. Client-submitted data is never trusted.
      - title: Least privilege everywhere
        body: The browser holds a public key and a short-lived session token. Only your server holds the secret key.
  - heading: How we protect the platform
    layout: definitions
    items:
      - title: API keys
        body: Shown once, stored as hashes, revocable at any time. Keys are scoped to test or live mode.
      - title: Accounts
        body: Passwords hashed with Argon2id. One-time codes are hashed, expire in minutes, and lock after repeated failures. Sessions use httpOnly, secure cookies and rotate on login.
      - title: Webhooks
        body: HMAC-signed with a timestamp to prevent forgery and replay. Delivery logs are visible and replayable.
      - title: Idempotency and integrity
        body: Duplicate requests and duplicate transaction signatures are rejected. State changes are atomic.
      - title: Data isolation
        body: Every query is scoped to the authenticated merchant. Test and live data are separated.
      - title: Sensitive changes
        body: Changing a payout wallet or creating live keys requires step-up verification and sends an email alert.
      - title: Abuse controls
        body: Rate limits by key, IP and account, plus bot protection on sign-up and code requests.
      - title: Audit trail
        body: Logins, key events and wallet changes are logged.
  - heading: Your responsibilities
    layout: prose
    body: Keep secret keys on the server, verify webhook signatures, and confirm payout wallet details before going live.
  - heading: What we do not do
    layout: prose
    body: |-
      - Hold funds.
      - Store private keys.
      - Store full wallet seed phrases.
      - Sell merchant data.
  - heading: Status and disclosure
    layout: prose
    body: |-
      Blew is an early-stage product. Independent security audits and formal compliance certifications are planned and are not yet complete.

      Report vulnerabilities to [security@blew.dev](mailto:security@blew.dev). We acknowledge reports and do not pursue good-faith research.
---
