# Authentication & Authorization

**Project:** Medora  
**Phase:** 05 – Authentication & Authorization  
**Status:** Email/password and role middleware implemented; integration testing and rate limiting remain pending  
**Last updated:** 2026-12-18

## 1. Purpose

This document records the current authentication design and implementation for Medora.

The backend uses the existing Express.js, TypeScript, MongoDB Native Driver, `bcryptjs`, `jsonwebtoken`, and cookie-parser dependencies. This phase documents the initial email/password and JWT flow only.

## 2. User Roles

Medora has three application roles:

| Role | Main responsibilities |
|---|---|
| `PATIENT` | Manage own profile, discover doctors, book appointments, view own records and prescriptions. |
| `DOCTOR` | Manage an approved doctor profile, availability, appointments, consultation notes and prescriptions within permitted access. |
| `ADMIN` | Manage platform users, verify doctor applications, review platform activity and access administrative analytics. |

### Role assignment rules

- Public registration exposes only Patient and Care Provider choices. Patient registration creates a `PATIENT` account; a Care Provider signup first creates a base `PATIENT` account, then uses the doctor application workflow.
- The public registration request must not accept a trusted role value from the client.
- Doctor registration/application is a separate server-controlled workflow. A doctor account must not become eligible for doctor-only operations until its doctor profile is approved by an administrator.
- An `ADMIN` account is provisioned through a controlled seed or administrative process. There is no public admin registration endpoint or admin self-selection on signup.
- A user cannot change their own role.
- Role changes and doctor verification must be performed by an authorized backend operation and recorded for audit.

## 3. Authentication Approach

### Initial method

- Email and password authentication.
- Password hashing with the installed `bcryptjs` package.
- Signed JWTs using the installed `jsonwebtoken` package.
- MongoDB is the source of truth for user identity, current role and account status.

Google OAuth is implemented as an additional authentication method. The frontend sends a short-lived signup/login intent (`PATIENT`, `DOCTOR`, or `ADMIN`) through an HttpOnly OAuth cookie. The backend always verifies the actual stored account role before issuing a session. A Google signup selected as Care Provider creates or reuses a base Patient account and sends the user to the existing doctor application; it never grants doctor privileges by itself. Google login does not silently create an account. Admin signup is disabled, and Admin login uses provisioned credentials.

### Password handling

- Accept a password of at least 8 characters and enforce bcrypt's supported input-size limit.
- Hash the password before inserting a user document.
- Use a bcrypt cost factor of 12 initially; benchmark it in the deployment environment before release.
- Store only `passwordHash`, never the original password.
- Never return `passwordHash` from an API, log it, or include it in a JWT.
- During login, compare the submitted password with the stored hash using bcrypt.

### JWT design

- Sign tokens with `JWT_SECRET`; the existing environment validator requires at least 32 characters.
- Use the existing `JWT_EXPIRES_IN` setting (currently defaults to `7d`).
- Use a minimal payload containing the user identifier as `sub`, plus standard `iat` and `exp` claims. Do not place passwords, medical data, or other sensitive information in the token.
- Verify the expected signing algorithm and token expiry on every authenticated request.
- The database remains authoritative for the user's current role and account status. Middleware must load the user from MongoDB rather than relying only on a potentially stale role claim.

### Browser token transport

The server stores the JWT in an **HttpOnly cookie**, not localStorage or sessionStorage.

Cookie requirements:
- `httpOnly: true`
- `secure: true` in production
- A deliberate `sameSite` policy based on the deployed client/API domains
- A cookie path covering the API routes
- Cookie lifetime aligned with JWT expiry

The frontend must send credentialed requests. CORS allows only the configured client origin. State-changing requests pass an Origin/Referer check against that same origin. Verify the final cookie behavior on the actual frontend/API domains before production.

The initial MVP uses one JWT with the configured expiry. Clearing the cookie on logout removes the browser's copy but does not revoke a copied token before expiry. Immediate token revocation/refresh-token rotation is a future security enhancement and must be designed before it is claimed as supported.

## 4. Account Lifecycle

### Patient

1. Patient selects Patient on the signup page and submits name, email and password or uses Google signup.
2. Backend validates the identity and normalizes the email.
3. Backend checks the unique email index.
4. Backend hashes the password and creates a `PATIENT` user (or reuses the same verified Google account).
5. Backend issues the authentication cookie and returns a safe public user object.

### Doctor

1. Applicant selects Care Provider on the signup page and creates/authenticates a base account using email/password or Google.
2. Applicant completes the professional application from the profile page.
3. Backend creates the doctor identity and doctor profile through a controlled flow.
4. Doctor profile begins with `PENDING_REVIEW` verification status.
5. Admin reviews submitted professional information and verifies the application.
6. Doctor-only operational routes require both the `DOCTOR` role and an `APPROVED` doctor profile.
7. Rejected or suspended doctor accounts must not perform doctor-only operations.

Doctor verification is separate from email verification. A verified email does not mean a doctor is professionally approved.

### Admin

- Admin accounts are provisioned through a controlled seed or administrative process.
- The seed process must hash the configured password and must never commit credentials.
- Do not expose an endpoint that lets a public user create or promote an Admin account.

## 5. Authentication Middleware

Implemented responsibility of `src/middleware/authenticate.ts`:

1. Read the JWT from the configured HttpOnly cookie (and support another transport only if explicitly designed).
2. Reject missing, malformed, invalid or expired tokens with `401 Unauthorized`.
3. Verify the signature and extract `sub`.
4. Load the corresponding user from MongoDB.
5. Reject missing or suspended accounts.
6. Attach a minimal authenticated-user context to the request.
7. Continue to the next middleware/controller.

Do not attach the full database document or password hash to the request context.

## 6. Role Authorization Middleware

Implemented responsibility of `src/middleware/authorize.ts`:

- Run after authentication.
- Accept one or more allowed roles.
- Return `403 Forbidden` when the authenticated user lacks the required role.
- Never treat a frontend-hidden button or page as authorization.
- For doctor operations, also check the doctor's approval status in the relevant doctor service or guard.
- Apply ownership checks in services/controllers for patient-owned and doctor-owned records. Role checks alone do not establish record ownership.

## 7. Security Rules

- Normalize email addresses consistently (trim and lowercase) before lookup and storage.
- Enforce a unique database index on normalized email.
- Use a generic login error such as "Invalid email or password" to avoid account enumeration.
- Validate all request input with Zod before business logic.
- Exclude password hashes and sensitive fields from API responses.
- Do not log passwords, JWTs, cookie values, medical records or payment secrets.
- Use HTTPS in production.
- Restrict CORS to the configured frontend origin.
- Registration/login rate limiting is not yet implemented and remains a production hardening task.
- Protect cookie-authenticated state-changing requests against CSRF when the deployment topology requires it.
- Check current account status and current role from MongoDB for protected requests.
- Apply least-privilege access to medical history, prescriptions and consultation notes. Patients can access their own records; doctors can access only records necessary for their authorized care relationship; Admin access must be limited and auditable.
- Never use AI or authentication claims as a substitute for medical or professional verification.

## 8. Current Authentication API Endpoints

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Create a base Patient account. Care Provider access requires the separate doctor application workflow. |
| POST | `/api/auth/login` | Public | Verify credentials and the selected account category, then issue JWT cookie. |
| POST | `/api/auth/logout` | Authenticated | Clear the authentication cookie. |
| GET | `/api/auth/me` | Authenticated | Return the current user's safe profile and role. |

Doctor application, doctor verification, password reset, email verification, OAuth and refresh-token endpoints are outside the initial Phase 05 API scope. They require their own design before implementation.

## 9. Expected Error Responses

| HTTP status | Meaning |
|---|---|
| `400` | Invalid request body or validation failure. |
| `401` | Missing/invalid/expired authentication or invalid login credentials. |
| `403` | Authenticated user is not allowed to perform the operation, or account/doctor state blocks the operation. |
| `409` | Email address already exists. |
| `500` | Unexpected server error; response must not expose internal details. |

## 10. Implementation Checklist

- [x] Patient registration creates only a `PATIENT` role.
- [x] Duplicate email registration is rejected with a unique email index.
- [x] Passwords are stored as bcrypt hashes.
- [x] Login rejects invalid credentials without revealing whether an email exists.
- [x] Successful login sets an HttpOnly JWT cookie.
- [x] Logout clears the cookie using matching cookie options.
- [x] `GET /api/auth/me` returns only safe user fields.
- [x] Missing, invalid and expired tokens return 401.
- [x] Role authorization returns 403 for disallowed roles.
- [x] Client input cannot assign or promote an Admin role.
- [x] Suspended accounts are denied protected access.
- [x] Doctor-only access requires approved doctor verification.
- [x] Sensitive user fields are excluded from standard user responses.

**Implementation status:** Core email/password JWT-cookie authentication and role checks are implemented. MongoDB-backed auth tests, rate limiting and deployment verification are still pending.
