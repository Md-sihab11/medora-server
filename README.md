# Medora Backend

Medora is a modular-monolith healthcare and telemedicine API built with Express 5, TypeScript, and the MongoDB Native Driver.

## Stack

- Node.js, Express 5, TypeScript (NodeNext / ESM)
- MongoDB Native Driver and Zod validation
- JWT authentication in HttpOnly cookies with bcryptjs password hashing
- Stripe-hosted Checkout (optional runtime configuration)
- Google GenAI for optional symptom-to-specialty navigation, with a rule-based fallback

## Local setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env`.
3. Configure `MONGODB_URI`, `DB_NAME`, `JWT_SECRET`, and `CLIENT_URL`.
4. Start the API with `npm run dev`.
5. Run `npm run build` and `npm test` before committing.

To create the first Admin account, set `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in `.env`, then run `npm run admin:seed`. The seed command refuses to overwrite an existing email.

## Environment

Required:
- `MONGODB_URI`
- `DB_NAME`
- `JWT_SECRET` (at least 32 characters)
- `CLIENT_URL`

Optional:
- `GOOGLE_API_KEY`: enables Gemini-backed specialty navigation. Without it, the API uses a conservative rule-based fallback.
- `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`: enable Stripe Checkout. Configure both together. If both are empty, the rest of the API remains available and payment checkout responds with HTTP 503.
- `STRIPE_PUBLISHABLE_KEY`: optional; hosted Checkout does not require it.

Use HTTPS for `CLIENT_URL` in production. Never commit real environment files or payment keys.

## Implemented modules

- Patient registration, login/logout, current-user and profile management
- Departments and clinics
- Doctor applications, Admin verification, public search and filters
- Doctor availability slot management
- Appointment booking, patient cancellation and doctor status workflow
- Stripe Checkout session creation, signed webhook processing and payment status lookup
- Prescriptions and appointment-verified reviews
- AI-assisted symptom navigation (not diagnosis or treatment)
- Admin user moderation, appointment listing and operator analytics

See [API Reference](docs/API_REFERENCE.md), [Payment Flow](docs/PAYMENT_FLOW.md), and [Implementation Status](docs/IMPLEMENTATION_STATUS.md).

## Health check

- `GET /health`: checks API process and MongoDB connectivity.
- `GET /`: basic API welcome response.

## Scope and limitations

Email verification, password reset, refresh-token rotation, Google OAuth, doctor resubmission after rejection, refunds, doctor payouts and net revenue accounting are not implemented. Slot-overlap validation is application-level and still needs multi-instance concurrency testing.

AI triage provides navigation guidance only. It is not medical advice, does not diagnose or prescribe, and must not replace professional evaluation or emergency services.

Build/schema CI does not replace MongoDB-backed integration tests, live payment-provider verification, privacy review, or deployment verification.
