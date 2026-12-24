---
title: Build payments on a verified on-chain core
description: Integrate Blew's payments API, checkout widget, and signed event stream.
status: published
label: Developers
subtitle: Blew is a payments API with a signed event stream. Your server decides what is owed. Blew verifies what was paid.
primaryCtaLabel: Quickstart
primaryCtaHref: /docs#quickstart
secondaryCtaLabel: API keys
secondaryCtaHref: /login
sections:
  - heading: Integration model
    layout: columns
    items:
      - title: Your server
        body: Creates the payment with a secret key and receives signed events.
      - title: Blew
        body: Issues a short-lived session to the widget, verifies the transaction on-chain, and delivers webhooks.
      - title: The customer
        body: Approves a transfer in their wallet. The browser only ever holds a public key and a session token.
    body: The client supplies a signature. The server decides everything else.
  - heading: Payment lifecycle
    layout: table
    table:
      headers: [State, Meaning]
      rows:
        - cells: [created, Payment created and awaiting the customer.]
        - cells: [processing, Signature received; transaction not yet finalised.]
        - cells: [paid, Transaction verified and finalised on-chain.]
        - cells: [expired, No valid transaction before expires_at.]
        - cells: [mismatch, 'A transaction arrived with the wrong amount, token or recipient. Needs your decision.']
        - cells: [paid_late, A valid transaction landed after expiry. Accept or refund.]
        - cells: [refunded, Merchant-initiated refund recorded.]
    body: Transitions are atomic, so a payment cannot be marked paid twice.
  - heading: Keys and environments
    layout: prose
    body: |-
      - `pk_test_` / `pk_live_`: public, safe in the browser, bound to allowed origins.
      - `sk_test_` / `sk_live_`: secret, server only, shown once, stored hashed.
      - The key determines the mode. Test and live payments, data and webhooks are isolated.
  - heading: Idempotency
    anchor: idempotency
    layout: prose
    body: Repeating a request with the same key returns the original payment. Reusing a key with a different body returns 409.
    snippets:
      - label: Create a payment
        language: cURL
        code: |-
          curl https://api.blew.dev/api/payments \\
            -H "Authorization: Bearer $BLEW_SECRET_KEY" \\
            -H "Idempotency-Key: order-123" \\
            -H "Content-Type: application/json" \\
            -d '{"amount":"25.00","currency":"USDC","reference":"order-123"}'
  - heading: Webhooks
    anchor: webhooks
    layout: tags
    body: Every event is signed and timestamped, delivered at least once. Deduplicate on the event id. Failed deliveries retry with exponential backoff, then move to a dead-letter queue you can replay from the dashboard.
    items:
      - title: payment.paid
      - title: payment.expired
      - title: payment.mismatch
      - title: payment.paid_late
      - title: payment.refunded
    snippets:
      - label: Verify a webhook (Node.js)
        language: JavaScript
        code: |-
          import crypto from "node:crypto";

          export function verify(rawBody, header, secret) {
            const fields = Object.fromEntries(header.split(",").map((part) => part.trim().split("=")));
            const timestamp = Number(fields.t);
            const signature = fields.v1;
            if (!Number.isFinite(timestamp) || !signature) return false;
            if (Math.abs(Date.now() / 1000 - timestamp) > 300) return false;

            const expected = crypto
              .createHmac("sha256", secret)
              .update(`${timestamp}.${rawBody}`)
              .digest("hex");
            const expectedBytes = Buffer.from(expected, "hex");
            const signatureBytes = Buffer.from(signature, "hex");
            return signatureBytes.length === expectedBytes.length &&
              crypto.timingSafeEqual(expectedBytes, signatureBytes);
          }
  - heading: Reconciliation
    layout: prose
    body: A background reconciler sweeps payments stuck in processing, retries RPC failures, and flags late or mismatched transactions. An RPC outage never marks a payment failed. It stays processing until the chain answers.
  - heading: Common integration patterns
    layout: cards
    items:
      - title: Checkout
        body: One payment per order. Fulfil on `payment.paid`.
      - title: Invoicing
        body: One payment per invoice, with the invoice number as reference. Reconcile by reference.
      - title: Marketplaces and subscriptions
        body: Use metadata for seller or plan identifiers and create recurring payments from your own scheduler. Native split payouts and subscriptions are not yet available.
  - heading: CLI
    layout: prose
    snippets:
      - label: Blew CLI
        language: Shell
        code: |-
          blew init       # new project
          blew login      # authenticate
          blew products   # manage products
          blew logs       # view logs
          blew deploy     # deploy
---
