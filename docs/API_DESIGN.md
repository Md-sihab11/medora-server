# API Design

**Project:** Medora  
**Backend:** Express.js 5 + TypeScript  
**Base URL (local):** `http://localhost:5000`  
**Phase 05 focus:** Authentication API contracts  
**Status:** Design draft – implementation has not started  
**Last updated:** 2026-12-17

## 1. API Conventions

- API requests and responses use JSON unless an endpoint explicitly requires another format.
- Route handlers validate incoming data with Zod before calling application services.
- Controllers handle HTTP concerns; business rules belong in services.
- Use the shared API response utility for consistent response envelopes.
- Use the global error handler for unexpected and application errors.
- Never return internal stack traces, database details, secrets or password hashes in production responses.

### Response envelope

Success responses should follow this shape:

```json
{
  "success": true,
  "message": "Request completed successfully",
  "data": {}
}
```

Error responses should follow the project's standard error format and must not expose internal implementation details.

## 2. Authentication Transport

The planned browser authentication mechanism is a JWT stored in an HttpOnly cookie.

- The API sets the cookie after successful registration/login.
- The browser sends it on credentialed requests.
- The API reads cookies through the existing cookie-parser middleware.
- The frontend must use credentialed requests.
- CORS must allow the exact configured client origin with credentials enabled.
- Production cookie options must match the real frontend/API deployment topology.
- Do not store JWTs in localStorage or sessionStorage.
- Add CSRF protection for cookie-authenticated state-changing requests when required by deployment.

The cookie name will be a centralized server constant, proposed as `medora_access_token`. Do not duplicate the string across controllers and middleware.

## 3. Public Authentication Endpoints

### 3.1 Register Patient

**Method:** `POST`  
**Path:** `/api/auth/register`  
**Access:** Public

Request body:

```json
{
  "name": "Sample Patient",
  "email": "patient@example.com",
  "password": "StrongPassword123"
}
```

Rules:
- `name`, `email` and `password` are required and validated.
- Normalize email by trimming and lowercasing.
- Reject an existing email with `409 Conflict`.
- Hash the password before persistence.
- Assign `role: "PATIENT"` and `accountStatus: "ACTIVE"` on the server.
- Ignore/reject client-supplied trusted fields such as `role`, `accountStatus`, `emailVerifiedAt` or `isAdmin`.
- Never accept an Admin role through this endpoint.
- On success, create the user, issue the planned HttpOnly JWT cookie and return a safe public user object.

**Success status:** `201 Created`

### 3.2 Login

**Method:** `POST`  
**Path:** `/api/auth/login`  
**Access:** Public

Request body:

```json
{
  "email": "patient@example.com",
  "password": "StrongPassword123"
}
```

Rules:
- Normalize email before lookup.
- Compare the supplied password against the stored bcrypt hash.
- Use a generic error for invalid email/password combinations.
- Reject suspended accounts.
- On success, update `lastLoginAt`, issue the JWT cookie and return the safe public user object.

**Success status:** `200 OK`  
**Invalid credentials:** `401 Unauthorized`

### 3.3 Logout

**Method:** `POST`  
**Path:** `/api/auth/logout`  
**Access:** Authenticated

Rules:
- Clear the authentication cookie using the same path and cookie attributes used when setting it.
- Return a successful response after clearing the browser cookie.
- Initial logout clears the browser cookie; it does not revoke a copied stateless JWT before expiry. Token revocation/refresh-token rotation is a future enhancement.

**Success status:** `200 OK`

### 3.4 Current User

**Method:** `GET`  
**Path:** `/api/auth/me`  
**Access:** Authenticated

Rules:
- Verify the JWT and load the current user from MongoDB.
- Return only public account fields.
- Do not return `passwordHash`, license documents, private verification notes or medical records.

Example response data:

```json
{
  "id": "user-object-id",
  "name": "Sample Patient",
  "email": "patient@example.com",
  "role": "PATIENT",
  "accountStatus": "ACTIVE"
}
```

**Success status:** `200 OK`

## 4. Authorization Conventions

Authentication answers "who is making the request?" Authorization answers "is this user allowed to perform this action?"

- Public routes do not require a JWT.
- Protected routes run authentication middleware before authorization middleware.
- Role-based access is checked on the backend.
- Data ownership is checked separately in the relevant service/controller.
- Doctor operations require the `DOCTOR` role and an approved doctor profile.
- Admin routes require the `ADMIN` role.
- A role supplied by the frontend is never trusted.

## 5. Standard Status Codes

| Status | Usage |
|---|---|
| `200` | Successful login, logout or current-user request. |
| `201` | Patient account created. |
| `400` | Zod/request validation error. |
| `401` | Missing/invalid/expired token or invalid credentials. |
| `403` | Authenticated user lacks permission or required account/doctor state. |
| `404` | Requested resource does not exist. |
| `409` | Duplicate email or conflicting resource. |
| `500` | Unexpected server error. |

## 6. Planned Route Protection Pattern

- `authenticate` verifies the token and loads the current active user.
- `authorize(...roles)` checks one or more allowed roles.
- Module services additionally enforce ownership and relationship rules.

Examples for later phases:

| Route group | Required access |
|---|---|
| `/api/auth/me` | Authenticated |
| Patient-owned appointment routes | Authenticated Patient + ownership |
| Doctor slot/appointment management | Approved Doctor + ownership |
| `/api/admin/*` | Admin |

These are access-design examples. The full endpoint list will be specified as each module is planned.

## 7. Out of Scope for Initial Phase 05

The following routes must not be implemented implicitly as part of the initial authentication work:

- Google OAuth
- Email verification delivery
- Password reset
- Refresh-token rotation or server-side token revocation
- Doctor application and professional verification
- Admin user/role management

Each requires an explicit contract and corresponding security rules before implementation.

## 8. Phase 05 API Acceptance Checklist

- [ ] Register Patient
- [ ] Login
- [ ] Logout
- [ ] Get current user
- [ ] Validate all input with Zod
- [ ] Set and clear the HttpOnly cookie correctly
- [ ] Return standard success/error envelopes
- [ ] Return correct 400, 401, 403 and 409 responses
- [ ] Never return password hashes or trusted internal fields
- [ ] Verify role and ownership on protected routes

**Implementation status:** Not started. Endpoint contracts are planned and must be tested after implementation.
