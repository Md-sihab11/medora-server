# Medora Backend Development Roadmap

**Repository:** `Md-sihab11/medora-server`  
**Architecture:** Modular Monolith  
**Stack:** Express 5, TypeScript, MongoDB Native Driver  
**Last updated:** 2026-12-17

## Development workflow

1. Define business rules and API contracts.
2. Implement a focused module.
3. Validate inputs and enforce ownership/role rules.
4. Add indexes and tests.
5. Commit meaningful changes.
6. Mark work verified only after the relevant checks pass.

## Phase 01–04: Foundation

**Status: COMPLETED**

- [x] Project initialization, TypeScript/Express setup and modular structure.
- [x] MongoDB Native Driver connection and environment validation.
- [x] Security middleware, API response helpers and global error handling.
- [x] Local MongoDB Atlas connectivity was previously confirmed by the user.

## Phase 05: Authentication and Authorization

**Status: CODE PRESENT; broader API/security verification pending**

- [x] Patient registration, bcrypt password hashing, JWT cookie login/logout.
- [x] Current-user endpoint and authenticated middleware.
- [x] Role authorization and safe user serialization.
- [ ] Email verification, password reset, refresh-token rotation and Google OAuth are deferred.

## Phase 06: User, Doctor and Clinic Management

**Status: CODE ADDED; live API verification pending**

- [x] User profile read/update.
- [x] Department and clinic public listing/admin management.
- [x] Doctor application and private professional credentials.
- [x] Admin approval/rejection with reviewer and timestamp.
- [x] Approved-doctor access guard.

## Phase 07: Doctor Search and Discovery

**Status: CORE SEARCH CODE ADDED**

- [x] Search by doctor name and department.
- [x] Filter by clinic, consultation fee and experience.
- [x] Sorting and server-side pagination.
- [ ] Condition-based search and geospatial distance ranking.

## Phase 08: Availability and Slots

**Status: SLOT CRUD CODE ADDED**

- [x] Doctor slot create/read/update/delete.
- [x] Reject overlapping intervals during slot creation/update.
- [x] Unique doctor/start-time index.
- [ ] Distributed concurrency protection for overlapping slot creation.

## Phase 09: Appointments

**Status: BOOKING WORKFLOW CODE ADDED**

- [x] Atomic reservation of an available slot.
- [x] Patient appointment history and patient-owned cancellation.
- [x] Doctor appointment history and status transitions.
- [x] Partial unique index for one active booking per slot.
- [ ] Live MongoDB concurrency and lifecycle tests.

## Phase 10: Payment

**Status: EXCLUDED BY USER REQUEST**

- SSLCommerz, payment initialization, callbacks, IPN/webhook, transaction verification, refunds and revenue accounting are intentionally not implemented.
- Appointment payment state is `NOT_INTEGRATED`; analytics returns no revenue value.

## Phase 11: Prescriptions and Reviews

**Status: CODE ADDED**

- [x] Doctor prescription and consultation-note creation for completed appointments.
- [x] Patient retrieval of own prescriptions.
- [x] One review per completed appointment.
- [x] Average doctor rating aggregation.
- [ ] Medical-data access-control review and integration tests.

## Phase 12: AI Assistant

**Status: CODE ADDED; PROVIDER SAFETY VERIFICATION PENDING**

- [x] Optional Google GenAI integration.
- [x] Specialty navigation and emergency keyword fallback.
- [x] Authenticated patient access and no-diagnosis disclaimer.
- [ ] Real-key Gemini integration and safety review.

## Phase 13: Admin and Analytics

**Status: CORE ADMIN/ANALYTICS CODE ADDED**

- [x] Admin user listing and account suspension/reactivation.
- [x] Admin doctor review queue.
- [x] Admin appointment listing.
- [x] `GET /api/analytics/operator` using MongoDB `$match`, `$group`, `$project`.
- [x] Appointment volume, patient/doctor counts and average ratings.
- [ ] Revenue reporting is excluded with payment integration.

## Phase 14: Testing and Security Review

**Status: AUTOMATED BUILD/SCHEMA TESTS PASS; INTEGRATION REVIEW PENDING**

- [x] Domain schema validation tests.
- [x] GitHub Actions `npm run build` passed on Node.js 24 at commit `af22aa1`.
- [x] GitHub Actions `npm test` passed at the same commit.
- [ ] MongoDB-backed API integration tests.
- [ ] Authentication/authorization tests.
- [ ] Concurrent booking and review race tests.
- [ ] Medical-data privacy and production security review.

## Phase 15: Documentation and Deployment

**Status: DOCUMENTATION ADDED; DEPLOYMENT PENDING**

- [x] Root README and environment setup guidance.
- [x] API reference and implementation status document.
- [ ] Production environment configuration.
- [ ] Backend deployment and live API verification.

## Current next action

Pull the latest `main` branch, then run `npm run build` and `npm test` locally. After that, verify the API workflows against the user's MongoDB Atlas database.

See `docs/API_REFERENCE.md` and `docs/IMPLEMENTATION_STATUS.md` for endpoint and verification details.
