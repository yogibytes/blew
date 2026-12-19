---
title: One integration for SOL and USDC payments
description: Create a payment, collect it through an embeddable widget, and receive signed confirmation after on-chain verification.
status: published
label: Product
subtitle: >-
  Blew lets a merchant create a payment, collect it through an embeddable widget, and receive a signed confirmation once the transaction is verified on-chain. Funds go straight to the merchant's wallet.
primaryCtaLabel: Start building
primaryCtaHref: /register
secondaryCtaLabel: Read the docs
secondaryCtaHref: /docs
sections:
  - heading: How a payment works
    layout: steps
    items:
      - title: Create
        body: Your server creates a payment with the amount, currency and your order reference.
      - title: Pay
        body: The customer opens the Blew widget and approves the transfer in their Solana wallet.
      - title: Verify
        body: >-
          Blew checks the transaction on-chain: recipient, amount, token and reference.
      - title: Confirm
        body: Your server receives a signed webhook and fulfils the order.
  - heading: What you get
    layout: cards
    items:
      - title: Checkout widget
        body: A drop-in component for your site. It handles wallet connection, transaction building and status. It never holds your secret key or decides the amount.
      - title: Payments API
        body: Create and retrieve payments from your backend. Requests are idempotent, so retries never create duplicates.
      - title: Webhooks
        body: Signed, timestamped events for every state change, delivered with retries and a replayable log.
      - title: Merchant dashboard
        body: Payments, API keys, webhook deliveries and payout settings in one place, with a clear test and live switch.
  - heading: Non-custodial by design
    layout: prose
    body: |-
      Payments move from the customer's wallet to the wallet you configure. Blew does not hold merchant funds and does not convert to fiat.

      Blew supports SOL and USDC on Solana. The customer pays the network fee, which is a fraction of a cent on Solana.
  - heading: Test and live
    layout: columns
    items:
      - title: Test
        body: Solana devnet, `sk_test_` and `pk_test_` keys, no verification needed. A visible Test badge appears across the dashboard and widget.
      - title: Live
        body: Solana mainnet, `sk_live_` and `pk_live_` keys, available after business verification. Test and live data never mix.
  - heading: Test on devnet. Go live when you're ready.
    anchor: get-started
    layout: closing
    items:
      - title: Start building
        href: /register
      - title: Talk to us
        href: mailto:hello@blew.dev
---
