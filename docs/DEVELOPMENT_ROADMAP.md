# Medora Backend Development Roadmap

**Repository:** `Md-sihab11/medora-server`  
**Architecture:** Modular Monolith  
**Stack:** Express 5, TypeScript, MongoDB Native Driver  
**Last updated:** 2026-12-18

## Development workflow

1. Define business rules and API contracts.
2. Implement a focused module.
3. Validate input and enforce ownership/role rules.
4. Add indexes and unit tests.
5. Run build and automated tests.
6. Consolidate changes into a reviewed commit.
7. Mark work verified only after the relevant checks pass.

## Phases 01–04: Foundation

**Code status: IMPLEMENTED**

- [x] Express 5, TypeScript ESM and modular structure.
- [x] MongoDB Native Driver connection and environment validation.
- [x] Helmet, CORS, request-origin checks, API response helpers and global error handling.

## Phase 05: Authentication and Authorization

**Code status: IMPLEMENTED; integration verification pending**

- [x] Patient registration, bcrypt password hashing and JWT cookie login/logout.
- [x] Current-user endpoint, active-account checks and role authorization.
- [x] HttpOnly cookie security and production HTTPS configuration.
- [ ] Email verification, password reset, refresh-token rotation and Google OAuth are deferred.

## Phases 06–07: User, Doctor, Clinic and Discovery

**Code status: IMPLEMENTED**

- [x] Profile read/update, department and clinic management.
- [x] Doctor application and private professional credentials.
- [x] Admin approval/rejection with reviewer and timestamp.
- [x] Approved-doctor guard and public doctor search/filter/sort/pagination.
- [ ] Condition-based search and geospatial distance ranking are deferred.

## Phase 08: Availability

**Code status: IMPLEMENTED; distributed concurrency limitation remains**

- [x] Doctor slot create/read/update/delete.
- [x] Future interval and duration validation, overlap checks and unique doctor/start-time index.
- [ ] Multi-instance overlap locking is not implemented.

## Phase 09: Appointments

**Code status: IMPLEMENTED; live concurrency verification pending**

- [x] Atomic reservation of an available slot.
- [x] Patient and doctor appointment history.
- [x] Ownership-checked cancellation/completion with payment-state guards.
- [x] Partial unique index for one active booking per slot.
- [ ] Live MongoDB concurrency and lifecycle tests.

## Phase 10: Payments

**Code status: Stripe Checkout implemented; provider onboarding and live verification pending**

- [x] Server-side fee calculation and hosted Checkout session.
- [x] Idempotent payment attempts and retry compare-and-set.
- [x] Signed webhook validation, out-of-order event handling and payment status lookup.
- [x] Gross successful-payment volume in Admin analytics.
- [ ] Live provider verification, refunds, doctor payouts and net revenue accounting are deferred.

## Phase 11: Prescriptions and Reviews

**Code status: IMPLEMENTED**

- [x] Doctor prescription creation for completed appointments.
- [x] Patient retrieval of own prescriptions.
- [x] One review per completed appointment and doctor rating aggregation.
- [ ] Medical-data integration and privacy tests.

## Phase 12: AI Assistant

**Code status: IMPLEMENTED; real provider-key verification pending**

- [x] Optional Google GenAI integration.
- [x] Specialty navigation and emergency keyword fallback.
- [x] No-diagnosis/no-prescription guardrails.
- [ ] Real-key Gemini integration and clinical safety review.

## Phase 13: Admin and Analytics

**Code status: IMPLEMENTED**

- [x] Admin user listing, suspension/reactivation and appointment listing.
- [x] Admin doctor review queue.
- [x] Operator analytics for activity, ratings and gross successfully captured payments.

## Phase 14: Testing and Security

**Status: AUTOMATED VERIFICATION PENDING FOR THE CONSOLIDATED COMMIT**

- [x] Domain schema unit tests.
- [x] GitHub Actions workflow for Node.js 24 build and tests.
- [ ] MongoDB-backed API integration tests.
- [ ] Authentication/authorization integration tests.
- [ ] Concurrent booking, cancellation and webhook tests.
- [ ] Medical-data privacy review.

## Phase 15: Documentation and Deployment

**Code status: DOCUMENTATION UPDATED; DEPLOYMENT IS USER-OPERATED**

- [x] README, API reference, payment flow and implementation status.
- [x] Production environment checklist and health endpoint.
- [ ] Deploy API and verify deployed environment.
