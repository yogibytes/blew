---
title: Start accepting SOL and USDC

description: Integrate the Blew API and checkout widget for Solana payments.
status: published
label: Documentation
subtitle: A payments API and checkout widget for SOL and USDC on Solana, from server-created payment to signed on-chain confirmation.
primaryCtaLabel: Create an account
primaryCtaHref: /register
sidebar:
  - title: Start here
    items:
      - label: Introduction
        href: /docs#introduction
      - label: Quickstart
        href: /docs#quickstart
  - title: Concepts
    items:
      - label: Payments
        href: /docs#payments
      - label: Keys and modes
        href: /docs#keys-and-modes
      - label: Idempotency
        href: /docs#idempotency
      - label: Webhooks
        href: /docs#webhooks
  - title: API reference
    items:
      - label: Create payment
        href: /docs#create-payment
      - label: Retrieve payment
        href: /docs#retrieve-payment
      - label: List payments
        href: /docs#list-payments
      - label: Webhook events
        href: /docs#webhook-events
  - title: Guides
    items:
      - label: Test mode
        href: /docs#test-mode
      - label: Going live
        href: /docs#going-live
      - label: Late and mismatched payments
        href: /docs#late-and-mismatched-payments
  - title: Updates
    items:
      - label: Changelog
        href: /docs#changelog
sections:
  - heading: Introduction
    anchor: introduction
    layout: prose
    body: Blew is a payments API and checkout widget for SOL and USDC on Solana. Your server creates a payment, the customer pays through the widget, and Blew sends a signed webhook after verifying the transaction on-chain.
  - heading: Quickstart
    anchor: quickstart
    layout: prose
    intro: Time to complete — about 10 minutes, on devnet.
    body: |-
      1. **Get your keys.** Sign in, open the dashboard and copy your test keys. The secret key is shown once.

      2. **Create a payment on your server.** Keep your secret key on the server and use an idempotency key for each order.

      3. **Open the widget in the browser.** The widget only shows status. Treat the webhook as the source of truth.

      4. **Handle the webhook.** Verify the signature against the raw body, deduplicate on event id, then fulfil the order. Respond with a 2xx within a few seconds; failed deliveries are retried.

      5. **Test it.** Use a devnet wallet funded from a Solana faucet, complete a payment, and watch the event appear in the dashboard under Webhooks.

      Common statuses: 401 invalid key; 409 idempotency conflict or duplicate signature; 422 validation failed; 429 rate limited.
    snippets:
      - label: Environment variables
        language: Shell
        code: |-
          BLEW_SECRET_KEY=sk_test_...
          NEXT_PUBLIC_BLEW_PUBLIC_KEY=pk_test_...
          BLEW_WEBHOOK_SECRET=whsec_...
      - label: Create a payment (Next.js API route)
        language: JavaScript
        code: |-
          export async function POST(request) {
            const { orderId } = await request.json();
            const response = await fetch("https://api.blew.dev/api/payments", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${process.env.BLEW_SECRET_KEY}`,
                "Idempotency-Key": orderId,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                amount: "25.00",
                currency: "USDC",
                reference: orderId,
              }),
            });
            return Response.json(await response.json(), { status: response.status });
          }
      - label: Example response
        language: JSON
        code: |-
          {
            "id": "pay_8f2c1a",
            "status": "created",
            "amount": "25.00",
            "currency": "USDC",
            "reference": "order-123",
            "mode": "test",
            "expires_at": "2026-12-20T10:15:00Z"
          }
      - label: Open the widget
        language: JSX
        code: |-
          import { BlewCheckout } from "blew-sdk/react";

          <BlewCheckout
            publicKey="pk_test_..."
            paymentId={payment.id}
            onSuccess={() => router.push("/thanks")}
          />
      - label: Verify the webhook
        language: JavaScript
        code: |-
          export async function POST(request) {
            const rawBody = await request.text();
            const signature = request.headers.get("blew-signature");
            if (!verify(rawBody, signature, process.env.BLEW_WEBHOOK_SECRET)) {
              return new Response(null, { status: 400 });
            }
            const event = JSON.parse(rawBody);
            if (event.type === "payment.paid") {
              await fulfilOrder(event.data.reference);
            }
            return new Response(null, { status: 200 });
          }
      - label: Error response
        language: JSON
        code: |-
          {
            "error": {
              "code": "invalid_amount",
              "message": "amount must be greater than 0"
            }
          }
  - heading: Payments
    anchor: payments
    layout: prose
    body: Create a payment for one order or invoice. The amount and currency come from your server, not from browser input. The customer approves the transaction in their wallet, and the payment remains pending until on-chain verification completes.
  - heading: Keys and modes
    anchor: keys-and-modes
    layout: prose
    body: |-
      - `pk_test_` and `pk_live_` are public keys. They can be used in the browser and are bound to allowed origins.
      - `sk_test_` and `sk_live_` are secret keys. Keep them on your server. A secret key is shown once and stored hashed.
      - The key determines the mode. Test and live payments, data and webhooks are isolated.
  - heading: Idempotency
    anchor: idempotency
    layout: prose
    body: Repeating a request with the same idempotency key returns the original payment. Reusing a key with a different request body returns 409.
  - heading: Webhooks
    anchor: webhooks
    layout: tags
    body: Verify each signature against the raw request body, check the timestamp, and deduplicate on the event id. Delivery is at least once; failed deliveries retry with exponential backoff before moving to a replayable dead-letter queue.
    items:
      - title: payment.paid
      - title: payment.expired
      - title: payment.mismatch
      - title: payment.paid_late
      - title: payment.refunded
  - heading: Create payment
    anchor: create-payment
    layout: prose
    body: Send a server-side POST request with amount, currency, reference and an idempotency key. Amounts must be positive decimal strings. Never expose a secret key to browser code.
  - heading: Retrieve payment
    anchor: retrieve-payment
    layout: prose
    body: Retrieve a payment by its identifier using a server-side secret key. Use the returned state for display; fulfil orders only after verifying the signed payment.paid webhook.
  - heading: List payments
    anchor: list-payments
    layout: prose
    body: List payments for the authenticated merchant. Use pagination for large result sets and keep test and live environments separate.
  - heading: Webhook events
    anchor: webhook-events
    layout: prose
    body: Events include payment.paid, payment.expired, payment.mismatch, payment.paid_late and payment.refunded. Each event has a unique id and a signed timestamped payload.
  - heading: Test mode
    anchor: test-mode
    layout: prose
    body: Use a devnet wallet funded from a Solana faucet. Test keys create devnet payments and do not require business verification. Test activity never mixes with live data.
  - heading: Going live
    anchor: going-live
    layout: prose
    body: |-
      - Complete business verification.
      - Set and confirm your payout wallet.
      - Create live keys and switch your environment variables.
      - Run one small real payment.
  - heading: Late and mismatched payments
    anchor: late-and-mismatched-payments
    layout: prose
    body: A mismatch means a transaction arrived with the wrong amount, token or recipient and needs your decision. A valid transaction after expiry is marked paid_late; accept or refund it. RPC outages leave a payment processing until the chain answers.
  - heading: Changelog
    anchor: changelog
    layout: prose
    body: No public changelog entries have been published yet.
---
