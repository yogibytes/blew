---
title: Simple pricing. No monthly fee.
description: Transparent pricing for test and live crypto payments.
status: published
label: Pricing
subtitle: You pay a percentage of successful live payments. Test mode is free.
primaryCtaLabel: Start building
primaryCtaHref: /register
sections:
  - heading: Plans
    layout: pricing
    items:
      - title: Test — Free
        body: |-
          - Solana devnet
          - Full API, widget, dashboard and webhooks
          - No verification required
        href: /register
        actionLabel: Start building
      - title: Live — 0.5% per successful payment
        body: |-
          - Solana mainnet, SOL and USDC
          - No setup fee, no monthly fee, no payout fee
          - Business verification required before first live payment
        href: /register
        actionLabel: Get live access
    body: >-
      Volume pricing available. Contact us at [hello@blew.dev](mailto:hello@blew.dev).
  - heading: Compared with the alternatives
    intro: Published rates for USDC and crypto checkout. Fees shown are processor fees only.
    layout: table
    table:
      headers: [Provider, Processor fee, Where funds go, Network fee, Verification]
      rows:
        - cells: [Blew, 0.5%, 'Your wallet, directly', Paid by customer, Business verification for live mode]
        - cells: ['Stripe (USDC)', 1.5%, 'USD bank or USDC', Included in fee, Full business verification]
        - cells: [BitPay, '2% + $0.25 under $500K/mo; 1.5% + $0.25 to $999K/mo; 1% + $0.25 above $1M/mo', 'Bank, USDC or BTC', Paid by customer, Full business verification]
        - cells: ['Coinbase Business', Not published, Coinbase account, Paid by customer, 'Coinbase account; US and Singapore only']
        - cells: ['MoonPay Commerce', Not published, 'Crypto or fiat', Varies, Varies]
        - cells: [Crossmint, Custom quote, 'USDC or fiat via partner', Configurable, Higher payout tiers]
    body: Competitor rates are taken from public provider pricing and comparison data reviewed in 2026. Coinbase Commerce was discontinued on 31 March 2026 and folded into Coinbase Business. Providers change pricing often; confirm with each provider. Fiat settlement and conversion fees, where offered, are additional.
  - heading: Worked example
    layout: table
    table:
      headers: [Provider, Monthly processor fee]
      rows:
        - cells: [Blew, '$50']
        - cells: ['Stripe (USDC)', '$150']
        - cells: [BitPay, '$200 plus $0.25 per invoice']
    body: The example uses $10,000 in monthly volume, before payout and conversion costs.
  - heading: Where Blew is not the right fit
    layout: prose
    body: Blew does not hold funds or convert to fiat. If you need USD in a bank account on a schedule, a processor that offers fiat settlement fits better. Blew is built for merchants who want funds in their own wallet.
  - heading: Frequently asked questions
    layout: faq
    items:
      - title: Are there other fees?
        body: No monthly, setup or payout fees. Customers pay the Solana network fee.
      - title: Is test mode really free?
        body: Yes, with no limits on devnet payments.
      - title: When is the fee charged?
        body: On each successful live payment, only after on-chain verification.
      - title: Do refunds return the fee?
        body: No. A refund returns the amount to the customer; the processing fee from the original successful payment is not refunded.
      - title: Do you offer volume pricing?
        body: >-
          Yes. Contact [hello@blew.dev](mailto:hello@blew.dev).
---
