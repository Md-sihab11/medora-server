# Medora Backend Development Roadmap

**Repository:** `Md-sihab11/medora-server`  
**Architecture:** Modular Monolith  
**Backend stack:** Express.js + TypeScript + MongoDB Native Driver  
**Last updated:** 2026-12-17

## Development Workflow

Follow this order for every feature:

1. Document the idea and business rules.
2. Review and finalize the design.
3. Implement the feature.
4. Test the feature and expected failure cases.
5. Make a meaningful Git commit.
6. Update this roadmap only after the work is actually complete.

A documentation milestone is not the same as an implementation milestone. Do not mark code or test work complete just because its design document exists.

---

## Phase 01 – Project Initialization

**Status: COMPLETED**

- [x] Finalize project name: Medora.
- [x] Create separate backend repository.
- [x] Connect GitHub remote.
- [x] Select Modular Monolith architecture.
- [x] Create initial backend folder structure.
- [x] Create initial documentation files.
- [x] Initialize package.json and TypeScript configuration.
- [x] Create `.env.example` and `.gitignore`.

## Phase 02 – Technology & Server Foundation

**Status: COMPLETED**

- [x] Install Express.js and TypeScript.
- [x] Install MongoDB Native Driver.
- [x] Install environment validation and configuration dependencies.
- [x] Install security, cookie and CORS dependencies.
- [x] Install bcryptjs and jsonwebtoken for planned authentication.
- [x] Install SSLCommerz and Google GenAI SDKs for later phases.
- [x] Configure environment validation.
- [x] Configure MongoDB connection helper.
- [x] Configure Express app and server entry point.
- [x] Add Helmet, CORS, JSON/urlencoded parsing and cookie-parser.
- [x] Add root health/welcome endpoint.
- [x] Add graceful server/database shutdown.

## Phase 03 – Error Handling & API Foundation

**Status: COMPLETED**

- [x] Create standard API response utility.
- [x] Create async handler utility.
- [x] Create custom AppError class.
- [x] Add global error handler.
- [x] Add not-found handler.
- [x] Register middleware in the correct order.

## Phase 04 – Database & Git Environment Security

**Status: COMPLETED – based on current verification**

- [x] Fix local `.env` text encoding issue.
- [x] Resolve/test MongoDB Atlas SRV records.
- [x] Verify MongoDB network port accessibility.
- [x] User confirmed the local API returned the Medora welcome response after starting the server. The current `server.ts` awaits `connectDatabase()` before listening, so this confirms the database startup path completed for that run.
- [x] User confirmed the `.env` file was not pushed to GitHub.
- [x] Keep `.env.example` as the shareable environment template.

**Security note:** If real credentials were ever present in a public commit, rotate them. A later `.gitignore` change does not erase earlier Git history.

## Phase 05 – Authentication & Authorization

**Status: IMPLEMENTATION IN PROGRESS – core email/password authentication added; local build and API tests pending**

### Design tasks
- [x] Define Patient, Doctor and Admin roles.
- [x] Define patient-only public registration rule.
- [x] Define controlled Admin provisioning rule.
- [x] Define separate doctor professional verification state.
- [x] Plan bcrypt password hashing.
- [x] Plan JWT authentication using existing environment configuration.
- [x] Define HttpOnly cookie transport and CORS expectations.
- [x] Define authentication and role-authorization middleware responsibilities.
- [x] Draft authentication endpoint contracts.
- [x] Draft initial user database schema and indexes.
- [x] Review the Phase 05 design before coding.

### Implementation tasks
- [x] Define TypeScript User and role types.
- [x] Implement user collection access and unique email index.
- [x] Implement safe public-user serialization.
- [x] Implement patient registration.
- [x] Implement bcrypt password hashing and verification.
- [x] Implement JWT signing and verification.
- [x] Implement login and logout.
- [x] Implement `GET /api/auth/me`.
- [x] Implement `authenticate` middleware.
- [x] Implement `authorize` middleware.
- [x] Prevent public role escalation and Admin self-registration.
- [ ] Test 400, 401, 403 and 409 responses.
- [ ] Test cookie behavior and protected endpoints.

### Explicitly deferred from initial Phase 05
- Google OAuth
- Email verification delivery
- Password reset
- Refresh-token rotation and immediate JWT revocation
- Doctor application and professional verification workflow
- Admin role/user management APIs

These features require separate design before implementation.

## Phase 06 – User, Doctor & Clinic Management

**Status: CODE ADDED – consolidated build/API verification pending**

- [x] Define backend-only scope, collections, access rules and API contracts in `docs/PHASE_06_USER_DOCTOR_CLINIC.md`

- [x] User profile management (pre-existing).
- [x] Doctor application and profile.
- [x] Private doctor license/credential submission.
- [x] Admin doctor verification workflow.
- [x] Department management.
- [x] Clinic and location management.

## Phase 07 – Doctor Search & Discovery

**Status: NOT STARTED**

- [ ] Search by department and condition.
- [ ] Search/filter by location.
- [ ] Filter by minimum and maximum consultation fee.
- [ ] Sorting.
- [ ] Server-side pagination using `skip()` and `limit()`.
- [ ] Compound search query.

## Phase 08 – Doctor Availability & Slot Management

**Status: NOT STARTED**

- [ ] Doctor availability management.
- [ ] Create/update/delete appointment slots.
- [ ] Prevent overlapping slots.
- [ ] Enforce database-level safeguards against duplicate booking.

## Phase 09 – Appointment Management

**Status: NOT STARTED**

- [ ] Book an appointment.
- [ ] Manage appointment lifecycle and status.
- [ ] Patient appointment history.
- [ ] Doctor appointment management.
- [ ] Handle concurrent booking attempts safely.
- [ ] Enforce ownership and role permissions.

## Phase 10 – Payment Integration

**Status: NOT STARTED**

- [ ] Configure SSLCommerz sandbox.
- [ ] Initialize payment.
- [ ] Handle success, failure and cancellation callbacks.
- [ ] Verify transactions on the backend.
- [ ] Store transaction records.
- [ ] Link verified payment state to appointments.

## Phase 11 – Prescriptions & Reviews

**Status: NOT STARTED**

- [ ] Prescription management.
- [ ] Consultation notes.
- [ ] Restrict medical history access.
- [ ] Patient reviews and doctor ratings.
- [ ] Calculate average ratings.

## Phase 12 – AI Assistant

**Status: NOT STARTED**

- [ ] Configure Google GenAI integration.
- [ ] Implement AI-guided symptom triage.
- [ ] Suggest relevant departments/specialists.
- [ ] Add safety guidance and disclaimers.
- [ ] Do not present AI output as diagnosis.
- [ ] Avoid exposing unnecessary patient data to the AI provider.

## Phase 13 – Admin Management & Analytics

**Status: NOT STARTED**

- [ ] Admin dashboard APIs.
- [ ] User and doctor verification management.
- [ ] Appointment management.
- [ ] Payment audit.
- [ ] Implement `GET /api/analytics/operator`.
- [ ] Use MongoDB `$match`, `$group` and `$project`.
- [ ] Calculate revenue, monthly appointment volume and average ratings.

## Phase 14 – Testing & Security Review

**Status: NOT STARTED**

- [ ] Unit tests for core services.
- [ ] Integration tests for API routes.
- [ ] Authentication and role authorization tests.
- [ ] Concurrent booking tests.
- [ ] Payment verification tests.
- [ ] Analytics aggregation tests.
- [ ] Medical-data access control review.
- [ ] Production security review.

## Phase 15 – Documentation & Deployment

**Status: NOT STARTED**

- [ ] Complete the main README.
- [ ] Document environment variables.
- [ ] Complete API documentation.
- [ ] Configure production environment.
- [ ] Deploy the backend.
- [ ] Verify production API and database connectivity.
- [ ] Verify payment callback configuration.
- [ ] Final deployment review.

---

## Current Project Snapshot

| Item | Current status |
|---|---|
| Completed phases | 01, 02, 03, 04 |
| Current phase | Consolidated feature verification |
| Phase 05 design | Prepared; awaiting review |
| Phase 05 implementation | Core auth/profile code exists; verification pending |
| Next action | Pull latest `main`, run build/tests, then fix any diagnostics |

**Current implementation note:** Backend feature modules have been committed to the default branch. GitHub Actions has passed `npm run build` and `npm test` on Node.js 24 at commit `af22aa1`. Local MongoDB/API integration workflows, concurrency behavior and security review remain pending. Payment integration is intentionally excluded. See `docs/IMPLEMENTATION_STATUS.md` and `docs/API_REFERENCE.md`.

**Tracking rule:** Only mark an implementation or test item complete after it has been implemented and verified.
