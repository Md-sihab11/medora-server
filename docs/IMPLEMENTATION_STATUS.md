# Implementation Status

Updated: 2026-12-18

## Implemented code

- [x] Express 5, TypeScript ESM, MongoDB Native Driver and Zod foundation
- [x] Environment validation, Helmet, CORS, request-origin checks and bounded JSON bodies
- [x] JWT authentication in HttpOnly cookies, bcrypt password hashing and role authorization
- [x] Patient registration/login/logout and profile management
- [x] Department and clinic listing/management
- [x] Doctor application, profile, Admin approval/rejection and approved-doctor guard
- [x] Public doctor discovery with name, department, clinic, fee and experience filters, sorting and pagination
- [x] Availability slot create/read/update/delete and overlap validation
- [x] Atomic slot reservation and appointment lifecycle
- [x] Stripe Checkout with server-priced BDT sessions, idempotent attempts and signed webhooks
- [x] Payment status lookup and gross-captured-payment analytics
- [x] Prescription creation for completed appointments and patient prescription retrieval
- [x] One review per completed appointment and doctor rating aggregation
- [x] Patient AI specialty navigation with emergency-keyword fallback and no-diagnosis guardrails
- [x] Admin user moderation, appointment listing and operator analytics
- [x] One-time trusted Admin seed script
- [x] MongoDB indexes initialized at server startup
- [x] Domain schema unit tests and GitHub Actions build/test workflow
- [x] API, payment-flow and setup documentation

## Verification status

- [ ] Latest GitHub Actions build and schema tests must pass after the final consolidated change.
- [ ] MongoDB-backed API integration tests.
- [ ] Authentication and role-authorization integration tests.
- [ ] Live concurrent booking/cancellation and payment-webhook tests.
- [ ] Live Stripe test-mode checkout and webhook verification.
- [ ] Production deployment and live API verification.
- [ ] Medical-data privacy review.

A TypeScript build and schema unit tests do not prove database behavior, multi-instance concurrency, payment-provider settlement, or production readiness.

## Known limitations and excluded scope

- Email verification, password reset, refresh-token rotation and Google OAuth.
- Doctor resubmission after rejection.
- Condition-based doctor search and geospatial distance ranking.
- Slot-overlap validation is application-level; distributed multi-instance locking is not implemented.
- Refunds, doctor payouts, Stripe fees/tax deductions and net revenue accounting.
- No production credentials are stored in the repository.

## Deployment checklist

1. Set `NODE_ENV=production` and an HTTPS `CLIENT_URL`.
2. Configure MongoDB URI/database and a unique JWT secret of at least 32 characters.
3. Configure both Stripe secret and webhook signing secret only when Stripe payments are enabled.
4. Register the deployed webhook URL `/api/payments/webhook` for the supported Checkout session events listed in [Payment Flow](PAYMENT_FLOW.md).
5. Run `npm run admin:seed` once with trusted Admin credentials if the database has no Admin account.
6. Verify `GET /health` after deployment.
