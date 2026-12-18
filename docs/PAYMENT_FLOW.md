# Medora Payment Flow

Medora uses Stripe Checkout for hosted card payment collection. Payment routes are optional at runtime: leave both `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` unset to keep the rest of the API available without payment processing. Checkout returns HTTP 503 until Stripe is configured.

## Environment

- `STRIPE_SECRET_KEY`: secret API key for the same Stripe account/mode as the webhook.
- `STRIPE_WEBHOOK_SECRET`: signing secret for the deployed webhook endpoint.
- `STRIPE_PUBLISHABLE_KEY`: optional; hosted Checkout does not require it.

Never commit real keys. Configure deployment secrets in the hosting provider.

## Flow

1. A patient books an available slot. The appointment starts with payment status `NOT_INTEGRATED`.
2. The patient requests `POST /api/payments/checkout` with the appointment ID. The API verifies ownership, appointment state, and server-side consultation fee.
3. The API creates or resumes one idempotent payment attempt and returns a Stripe Checkout URL.
4. Stripe sends signed Checkout events to `POST /api/payments/webhook`. The route uses the raw request body and verifies `stripe-signature`.
5. A verified paid session marks the payment `SUCCEEDED` and appointment `PAID`. Failed or expired sessions mark the payment and appointment `FAILED`.
6. The patient can query `GET /api/payments/appointment/:appointmentId` for the server-confirmed payment state.

The browser success URL is not treated as proof of payment. Only the verified webhook updates a payment to paid.

## Retry and consistency

- A unique index permits one payment record per appointment.
- Checkout attempts have unique attempt IDs and deterministic Stripe idempotency keys.
- Retry uses a compare-and-set update against the payment's current status and update timestamp.
- Webhook metadata allows an event to be associated with its attempt if it arrives before the checkout request saves the session ID.
- Duplicate and out-of-order events do not downgrade a successful payment.
- Appointment cancellation is blocked while payment is pending or already paid. Paid appointment cancellation requires a refund workflow, which is not implemented.

## Currency and accounting

Amounts are calculated from the appointment fee stored by the server, converted to BDT minor units for Stripe. Analytics reports gross successfully captured payment volume only. Refunds, provider fees, taxes, and doctor payouts are not accounted for.

Stripe merchant onboarding, supported country eligibility, currency support, and settlement terms must be confirmed for the actual merchant account before enabling live payments.
