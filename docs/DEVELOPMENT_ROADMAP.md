# Medora Backend Development Roadmap

**Repository:** `Md-sihab11/medora-server`  
**Architecture:** Modular Monolith  
**Stack:** Express 5, TypeScript, MongoDB Native Driver  
**Last updated:** 2026-12-21

## Development Workflow

1. Review existing implementation before adding a feature.
2. Define business rules and API contracts.
3. Implement the feature inside its relevant module.
4. Add validation and authorization.
5. Add or update database indexes when necessary.
6. Run the TypeScript build.
7. Run automated tests.
8. Perform relevant API and integration testing.
9. Update documentation.
10. Consolidate changes into a reviewed commit.

A feature is not considered fully verified only because its code has been written.

## Phase 01-04: Backend Foundation

**Code status: IMPLEMENTED**

- [x] Express 5 and TypeScript setup.
- [x] MongoDB Native Driver connection.
- [x] Environment validation.
- [x] Modular backend structure.
- [x] Helmet, CORS and cookie parsing.
- [x] Standard API response utilities.
- [x] Global error handling.
- [x] Health endpoint.

## Phase 05: Authentication and Authorization

**Code status: IMPLEMENTED**

- [x] Patient registration.
- [x] bcrypt password hashing.
- [x] JWT authentication.
- [x] HttpOnly cookie transport.
- [x] Login and logout.
- [x] Current-user endpoint.
- [x] Authentication middleware.
- [x] Role authorization.
- [x] Active-account checks.
- [ ] Email verification.
- [ ] Password reset.
- [ ] Refresh-token rotation.
- [ ] Google OAuth.

The deferred items require separate implementation and security design.

## Phase 06-07: Users, Doctors and Discovery

**Code status: IMPLEMENTED**

- [x] User profile retrieval and updates.
- [x] Department management.
- [x] Clinic management.
- [x] Doctor application.
- [x] Doctor profile management.
- [x] Admin approval and rejection.
- [x] Approved-doctor access guard.
- [x] Doctor search and filtering.
- [x] Search pagination and sorting.
- [ ] Condition-based doctor discovery.
- [ ] Geospatial distance ranking.
- [ ] Doctor resubmission after rejection.

## Phase 08: Availability

**Code status: IMPLEMENTED; INTEGRATION VERIFICATION PENDING**

- [x] Create doctor availability slots.
- [x] List doctor slots.
- [x] Public available-slot search.
- [x] Update availability slots.
- [x] Delete available slots.
- [x] Validate slot duration and future time.
- [x] Prevent overlapping slots.
- [x] MongoDB-backed per-doctor availability locking.
- [ ] Live concurrent-write verification.
- [ ] Multi-instance deployment verification.

Availability locking uses the `availability_locks` collection with a lease-based lock. The lock protects the current create and update workflows. Deletion is not wrapped in the same lock.

## Phase 09: Appointments

**Code status: IMPLEMENTED; INTEGRATION VERIFICATION PENDING**

- [x] Book an available slot.
- [x] Atomic slot reservation.
- [x] Patient appointment history.
- [x] Doctor appointment history.
- [x] Appointment status management.
- [x] Ownership validation.
- [x] Payment-state cancellation restrictions.
- [ ] Live concurrent booking tests.
- [ ] Full appointment lifecycle integration tests.

## Phase 10: Payments

**Code status: STRIPE CHECKOUT IMPLEMENTED; LIVE PROVIDER VERIFICATION PENDING**

- [x] Optional Stripe configuration.
- [x] Server-side consultation fee calculation.
- [x] Stripe Checkout session creation.
- [x] Payment attempt handling.
- [x] Idempotency support.
- [x] Signed webhook verification.
- [x] Payment status lookup.
- [x] Admin payment listing and detail endpoints.
- [x] Gross successful-payment analytics.
- [ ] Live Stripe test-mode verification.
- [ ] Refund processing.
- [ ] Doctor payouts.
- [ ] Net revenue accounting.

## Phase 11: Prescriptions and Reviews

**Code status: IMPLEMENTED**

- [x] Doctor prescription creation.
- [x] Prescription eligibility checks.
- [x] Patient prescription retrieval.
- [x] Patient reviews.
- [x] Completed-appointment review eligibility.
- [x] One review per eligible appointment.
- [x] Doctor rating aggregation.
- [ ] Expanded medical-data privacy tests.

## Phase 12: AI Assistant

**Code status: IMPLEMENTED; PROVIDER VERIFICATION PENDING**

- [x] AI triage endpoint.
- [x] Optional Google GenAI integration.
- [x] Rule-based fallback.
- [x] Emergency keyword handling.
- [x] Specialty recommendations.
- [x] AI doctor matching.
- [x] Doctor preference filtering.
- [ ] Live Gemini provider verification.
- [ ] Clinical safety review.

AI features are advisory and must not be presented as diagnosis or treatment.

## Phase 13: Admin and Analytics

**Code status: IMPLEMENTED**

- [x] Admin user listing.
- [x] Account suspension and reactivation.
- [x] Admin appointment listing.
- [x] Doctor application review.
- [x] Admin payment listing.
- [x] Admin payment detail retrieval.
- [x] Operator analytics.
- [x] Date-range analytics filtering.
- [ ] Full analytics integration verification.

## Phase 14: Contact and Support

**Code status: IMPLEMENTED; API VERIFICATION PENDING**

- [x] Patient support ticket creation.
- [x] Doctor support ticket creation.
- [x] User's own ticket listing.
- [x] Admin ticket listing.
- [x] Ticket status updates.
- [x] Admin reply support.
- [ ] Appointment-reference ownership verification.
- [ ] Support API integration tests.

## Phase 15: Automated Testing

**CODE STATUS: UNIT TESTS EXPANDED**

- [x] Domain schema unit tests.
- [x] Authentication and user schema tests.
- [x] Doctor and clinic schema tests.
- [x] Availability and appointment schema tests.
- [x] Payment and prescription schema tests.
- [x] Review, AI and support schema tests.
- [x] GitHub Actions build/test workflow.
- [x] User-reported test result: 26 passed, 0 failed.
- [ ] Final consolidated build verification.
- [ ] MongoDB-backed API integration tests.
- [ ] Authentication and authorization integration tests.
- [ ] Concurrent booking and availability tests.
- [ ] Payment webhook integration tests.

The 26 passing tests validate domain schemas. They do not represent full API or database integration coverage.

## Phase 16: Documentation and Deployment

**STATUS: DOCUMENTATION UPDATE IN PROGRESS**

- [x] README.
- [x] API reference.
- [x] Payment flow documentation.
- [x] Implementation status.
- [x] System architecture update.
- [x] Database design update.
- [x] Development roadmap update.
- [ ] Final documentation review.
- [ ] Final TypeScript build.
- [ ] Final automated test run.
- [ ] Live API verification.
- [ ] Production deployment verification.

## Final Completion Criteria

The backend can be considered ready for final handoff after:

1. All documentation reflects the actual implementation.
2. `npm run build` succeeds.
3. `npm test` succeeds.
4. Relevant API endpoints are tested.
5. MongoDB-backed behavior is verified.
6. Payment test-mode behavior is verified where configured.
7. Production health endpoint is checked.
8. Known limitations are documented.