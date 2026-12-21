# System Architecture

**Project:** Medora Healthcare Platform  
**Architecture:** Modular Monolith  
**Backend:** Express.js 5, TypeScript, MongoDB Native Driver  
**Status:** Core backend modules implemented; final integration and production verification pending  
**Last updated:** 2026-12-21

## 1. Architecture Overview

Medora is built as a Modular Monolith. A single Express application exposes the backend API, while feature modules separate routes, controllers, repositories, validation schemas and domain types.

The backend and planned Next.js frontend are deployed and maintained separately.

### Technology Stack

| Concern | Technology |
|---|---|
| Runtime | Node.js |
| Language | TypeScript |
| HTTP framework | Express.js 5 |
| Database | MongoDB Atlas |
| Database access | MongoDB Native Driver |
| Validation | Zod |
| Password hashing | bcryptjs |
| Authentication | JWT with HttpOnly cookies |
| Security headers | Helmet |
| Cross-origin requests | cors |
| Cookie parsing | cookie-parser |
| AI integration | Google GenAI SDK, optional |
| Payment integration | Stripe Checkout, optional |

## 2. Application Foundation

| File | Responsibility |
|---|---|
| `src/app.ts` | Express middleware, route mounting and error handling |
| `src/server.ts` | Database connection, index initialization and HTTP server lifecycle |
| `src/config/env.ts` | Environment variable validation |
| `src/config/database.ts` | MongoDB client and database connection |
| `src/middleware/authenticate.ts` | JWT verification and current-user loading |
| `src/middleware/authorize.ts` | Role-based access control |
| `src/middleware/error-handler.ts` | Centralized error handling |
| `src/middleware/not-found.ts` | Unknown-route handling |
| `src/lib/api-response.ts` | Standard API response utility |
| `src/lib/async-handler.ts` | Async route error forwarding |

`GET /health` checks API availability and MongoDB connectivity.

## 3. Feature Modules

| Module | Responsibility |
|---|---|
| `auth` | Registration, login, logout and current-user authentication |
| `users` | User profile and account management |
| `doctors` | Doctor applications, profiles and approval lifecycle |
| `departments` | Medical departments and specialties |
| `clinics` | Clinic information and management |
| `availability` | Doctor time slots and overlap prevention |
| `appointments` | Slot booking and appointment lifecycle |
| `payments` | Stripe Checkout, payment attempts and webhook processing |
| `prescriptions` | Prescription creation and patient retrieval |
| `reviews` | Patient reviews and doctor rating aggregation |
| `ai` (`src/modules/ai/`) | AI triage and doctor matching |
| `admin` | User moderation, doctor review and payment management |
| `analytics` | Operator analytics and payment summaries |
| `support` | Patient/doctor support tickets and admin responses |

## 4. Request Lifecycle

### Public request

```text
Client
  |
  v
Express application
  |
  v
Route and input validation
  |
  v
Controller
  |
  v
Repository / MongoDB
  |
  v
Standard API response
```

### Authenticated request

```text
Browser
  |
  | HttpOnly JWT cookie
  v
Express application
  |
  v
Authentication middleware
  | Verify JWT and load active user
  v
Authorization middleware
  | Check permitted role
  v
Controller
  | Validate ownership and business rules
  v
Repository
  |
  v
MongoDB
```

Authentication establishes identity. Authorization and ownership checks determine whether the user can access a particular operation or record.

## 5. Important Business Boundaries

- Public registration creates a Patient account. Clients cannot assign trusted roles.
- Doctor-only operations require an approved doctor profile.
- Admin accounts are provisioned through a controlled seed process.
- Appointment booking uses a server-controlled availability slot.
- Payment amounts are calculated from server-side appointment data.
- Only a verified Stripe webhook can confirm successful payment.
- AI triage and doctor matching are advisory and do not provide a medical diagnosis.
- Support tickets are scoped to their submitting user; administrative operations require Admin authorization.
- Medical records and prescriptions require explicit ownership and relationship checks.

## 6. Availability Concurrency

Availability writes use a MongoDB-backed per-doctor lock stored in `availability_locks`.

The lock uses a unique doctor identifier, a random ownership token and a 60-second lease. Slot creation and updates acquire the lock before checking for overlapping slots and applying the write.

This provides cross-instance serialization for those protected availability operations. Slot deletion is not wrapped in this lock. Booking separately uses an atomic slot-status update and database constraints.

Live concurrent-request and multi-instance behavior still requires integration testing.

## 7. Payment Architecture

Stripe Checkout is optional. The rest of the API can run without payment credentials.

The payment module:
- Calculates amounts from server-side appointment data.
- Creates or resumes idempotent payment attempts.
- Verifies webhook signatures using the raw request body.
- Updates payment state from verified provider events.
- Prevents duplicate or out-of-order events from downgrading a successful payment.

Refunds, doctor payouts and net revenue accounting are not implemented.

See [Payment Flow](PAYMENT_FLOW.md).

## 8. Security and Privacy Boundaries

- Validate untrusted request data with Zod.
- Use least-privilege role authorization.
- Check record ownership independently of role checks.
- Read current account status and role from MongoDB.
- Never expose password hashes, payment secrets or private professional credentials.
- Restrict CORS to the configured client origin.
- Use HttpOnly cookies and HTTPS in production.
- Keep credentials in environment variables.
- Apply explicit access checks to prescriptions and other medical data.
- Treat AI output as advisory, not clinical authority.

Authentication rate limiting and broader medical-data privacy testing remain production-hardening tasks.

## 9. Architecture Constraints

1. Keep the initial backend as one deployable application.
2. Keep business rules within their relevant feature modules.
3. Continue using the MongoDB Native Driver.
4. Avoid adding an ORM or a second authentication framework without an explicit design decision.
5. Keep route handlers focused on HTTP concerns.
6. Add indexes for important uniqueness and query patterns.
7. Update architecture documentation when implementation decisions change.

## 10. Related Documents

- [Documentation Index](README.md)
- [Database Design](DATABASE_DESIGN.md)
- [Authentication](AUTHENTICATION.md)
- [API Reference](API_REFERENCE.md)
- [Payment Flow](PAYMENT_FLOW.md)
- [Development Roadmap](DEVELOPMENT_ROADMAP.md)
- [Implementation Status](IMPLEMENTATION_STATUS.md)