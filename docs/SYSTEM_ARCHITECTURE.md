# System Architecture

**Project:** Medora Healthcare Platform  
**Architecture style:** Modular Monolith  
**Backend:** Express.js 5 + TypeScript + MongoDB Native Driver  
**Status:** Modular monolith implemented; integration and production verification remain pending  
**Last updated:** 2026-12-18

## 1. Architecture Overview

Medora uses a Modular Monolith for the backend. The API is one deployable Express application, organized into feature modules with clear responsibilities. Modules share the same MongoDB database but should not mix unrelated business rules.

The backend is developed separately from the planned Next.js frontend.

### Current technology

| Concern | Technology |
|---|---|
| Runtime | Node.js |
| Language | TypeScript |
| HTTP server | Express.js 5 |
| Database | MongoDB Atlas |
| Database access | MongoDB Native Driver |
| Input validation | Zod |
| Password hashing | bcryptjs |
| JWT | jsonwebtoken |
| Security headers | Helmet |
| Cross-origin requests | cors |
| Cookie parsing | cookie-parser |
| AI provider SDK | Google GenAI SDK (optional, with rule-based fallback) |
| Payment SDK | Stripe SDK (optional hosted Checkout integration) |

## 2. Current Backend Foundation

The repository currently contains these implemented foundation files:

- `src/app.ts`: configures Express, Helmet, CORS, request parsers, cookie-parser, root route and terminal middleware.
- `src/server.ts`: connects to MongoDB before listening for HTTP requests and closes the server/database on shutdown.
- `src/config/env.ts`: loads and validates environment variables with Zod.
- `src/config/database.ts`: creates the MongoDB client, selects the database and pings it.
- `src/middleware/error-handler.ts`: global error handling.
- `src/middleware/not-found.ts`: not-found handling.
- `src/lib/api-response.ts`: shared response utility.
- `src/lib/async-handler.ts`: asynchronous handler utility.
- `src/application/errors/app-error.ts`: application error class.

Feature API modules are mounted under `/api`; `GET /health` checks MongoDB connectivity.

## 3. Current Module Boundaries

The following modules currently exist in `src/modules`: 

| Module | Responsibility |
|---|---|
| `auth` | Registration, login, logout, current-user session/JWT handling. |
| `users` | User profile and account management. |
| `doctors` | Doctor profiles, applications and verification lifecycle. |
| `departments` | Medical department/specialty data. |
| `clinics` | Clinic and location management. |
| `availability` | Doctor availability and time slots. |
| `appointments` | Booking and appointment lifecycle. |
| `payments` | Stripe Checkout, signed webhook processing and payment status. |
| `prescriptions` | Prescriptions and consultation notes. |
| `reviews` | Patient reviews and doctor ratings. |
| `ai-assistant` | AI-guided triage and specialist/department suggestions. |
| `admin` | Administrative operations and verification controls. |
| `analytics` | Aggregated platform/operator analytics. |

Each feature module should keep its route/controller/service/data-access responsibilities cohesive. Avoid creating an elaborate abstraction for simple operations; add layers where they provide a clear boundary or testable business rule.

## 4. Request Flow

### Public request

```text
Client
  |
  v
Express app
  |
  v
Route
  |
  v
Zod validation
  |
  v
Controller
  |
  v
Application service
  |
  v
MongoDB Native Driver
  |
  v
Standard API response
```

### Protected request

```text
Client (HttpOnly JWT cookie)
  |
  v
Express app / cookie-parser
  |
  v
Route
  |
  v
authenticate middleware
  |  verify JWT and load current active user
  v
authorize middleware
  |  check allowed role
  v
Controller / service
  |  check record ownership and business rules
  v
MongoDB
```

Authentication and authorization are separate. A valid token proves identity; it does not automatically grant access to every resource.

## 5. Phase 05 Authentication Boundaries

### Auth module

Owns:
- Patient registration
- Email/password login
- JWT issue and verification support
- Logout cookie handling
- Current authenticated user response

### Users module

Owns:
- User identity/profile data
- Account status
- Safe public-user serialization
- User lookup and account updates

### Shared middleware

- `authenticate.ts`: validates the JWT, loads the current user and attaches a minimal request identity.
- `authorize.ts`: checks required roles.
- Module services: enforce record ownership and domain-specific access rules.

Both middleware are implemented: `authenticate.ts` validates the HS256 JWT cookie and loads the active user from MongoDB; `authorize.ts` checks the current database role.

## 6. Data and Trust Boundaries

- MongoDB is the source of truth for user role and account status.
- JWTs carry only minimal identity claims; never include passwords or medical information.
- A client cannot assign its own role or doctor verification state.
- Admin privileges are provisioned through a controlled process.
- Doctor professional approval is separate from login authentication.
- Medical records, prescriptions and consultation notes require explicit patient/doctor relationship checks.
- External payment callbacks must be verified by the backend before an appointment is marked paid.
- AI output is advisory and must not be represented as a diagnosis.

## 7. Security and Privacy Baseline

- Validate untrusted input at API boundaries.
- Use least-privilege authorization.
- Do not expose password hashes, private doctor credentials, payment secrets or medical data in public responses.
- Restrict CORS to the configured client origin.
- Use HttpOnly cookies for browser JWT transport as defined in `AUTHENTICATION.md`.
- Use HTTPS and production cookie settings in deployment.
- Origin/Referer checks provide a basic CSRF boundary for browser state-changing requests. Add and test rate limiting for authentication and AI endpoints before public production use.
- Keep secrets in environment variables, never in source control.

## 8. Architecture Constraints

1. Keep one backend application for the initial product.
2. Keep business logic inside the relevant module/service, not in route definitions.
3. Use the MongoDB Native Driver already selected for the project.
4. Avoid introducing an ORM/ODM or a second authentication framework without a documented decision.
5. Modules may share common utilities, but should not import another module's internal implementation arbitrarily.
6. Implement and test one phase at a time.
7. Update this document when a real architecture decision changes.

## 9. Related Documents

- [Project Overview](PROJECT_OVERVIEW.md)
- [Requirements](REQUIREMENTS.md)
- [Database Design](DATABASE_DESIGN.md)
- [API Design](API_DESIGN.md)
- [Authentication & Authorization](AUTHENTICATION.md)
- [Payment Flow](PAYMENT_FLOW.md)
- [Development Roadmap](DEVELOPMENT_ROADMAP.md)
