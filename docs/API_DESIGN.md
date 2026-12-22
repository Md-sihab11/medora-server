# Medora API Design

**Project:** Medora Healthcare Platform  
**Backend:** Express.js 5 + TypeScript  
**Database:** MongoDB Native Driver  
**Base URL (local):** `http://localhost:5000`  
**Last updated:** 2026-12-21

## 1. API Conventions

- API requests and responses use JSON unless an endpoint requires another format.
- Request bodies and query parameters are validated using Zod.
- Controllers handle HTTP concerns.
- Repositories handle database operations.
- Business rules and ownership checks are enforced by the backend.
- Unexpected errors are handled by the global error handler.
- Sensitive information must never be returned in public API responses.

### Standard success response

```json
{
  "success": true,
  "message": "Request completed successfully",
  "data": {}
}
```

Some list endpoints also return pagination metadata.

### Error handling

| Status | Meaning |
|---|---|
| 400 | Invalid input or validation error |
| 401 | Authentication required or invalid credentials |
| 403 | Insufficient permissions |
| 404 | Resource not found |
| 409 | Resource conflict |
| 500 | Unexpected server error |

## 2. Authentication Design

Authentication uses JWTs stored in HttpOnly cookies.

- Registration creates a Patient account.
- Login validates credentials and issues the cookie.
- Logout clears the cookie.
- Protected routes verify the JWT.
- Authentication middleware loads the current user from MongoDB.
- Authorization middleware checks the user's current role.
- Record ownership is checked separately.

The backend does not trust role values supplied by the frontend.

## 3. API Route Groups

### Health

| Method | Endpoint | Access |
|---|---|---|
| GET | `/` | Public |
| GET | `/health` | Public |

### Authentication

| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/auth/register` | Public |
| POST | `/api/auth/login` | Public |
| POST | `/api/auth/logout` | Authenticated |
| GET | `/api/auth/me` | Authenticated |

### Users

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/users/me` | Authenticated |
| PATCH | `/api/users/me` | Authenticated |

Users can update their own permitted profile fields. Trusted fields such as role and account status cannot be assigned through profile updates.

### Departments

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/departments` | Public |
| POST | `/api/departments` | Admin |
| PATCH | `/api/departments/:id` | Admin |

### Clinics

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/clinics` | Public |
| POST | `/api/clinics` | Admin |
| PATCH | `/api/clinics/:id` | Admin |

### Doctors

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/doctors` | Public |
| POST | `/api/doctors/apply` | Patient |
| GET | `/api/doctors/me` | Doctor |

### Admin Doctor Review

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/admin/doctors/pending` | Admin |
| PATCH | `/api/admin/doctors/:id/review` | Admin |

Doctor-only operational access requires an approved doctor profile.

### Doctor Search Parameters

| Parameter | Purpose |
|---|---|
| `q` | Search doctor name, bio or qualifications |
| `departmentId` | Filter by department |
| `clinicId` | Filter by clinic |
| `city` | Filter by clinic city |
| `minFee` | Minimum consultation fee |
| `maxFee` | Maximum consultation fee |
| `minExperience` | Minimum experience |
| `maxExperience` | Maximum experience |
| `sort` | `newest`, `fee-low`, `fee-high`, `experience` |
| `page` | Page number |
| `limit` | Results per page |

### Availability

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/availability` | Public |
| POST | `/api/availability` | Approved Doctor |
| GET | `/api/availability/me` | Approved Doctor |
| PATCH | `/api/availability/:id` | Approved Doctor |
| DELETE | `/api/availability/:id` | Approved Doctor |

Available-slot search supports doctor, clinic and date-range filters.

Doctor slot management is restricted to the owning doctor.

### Appointments

| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/appointments` | Patient |
| GET | `/api/appointments/me` | Patient or Doctor |
| PATCH | `/api/appointments/:id/status` | Patient or Doctor |

Booking requires an available server-side slot reference.

`GET /api/appointments/me` includes `patient: { id, name, avatarUrl }` for appointment cards; the value is `null` only when the referenced user record cannot be found.

Appointment status updates are restricted by ownership and business rules. Supported updates include completion and cancellation, subject to payment restrictions.

### Payments

| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/payments/checkout` | Patient, own appointment |
| GET | `/api/payments/appointment/:appointmentId` | Patient, own appointment |
| POST | `/api/payments/webhook` | Verified Stripe event |
| GET | `/api/admin/payments` | Admin |
| GET | `/api/admin/payments/:id` | Admin |

Admin payment listing supports pagination and filters such as status, patient, appointment and date range.

Payment functionality requires Stripe credentials. The backend calculates amounts from appointment data. A successful browser redirect is not proof of payment.

### Prescriptions

| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/prescriptions` | Approved Doctor |
| GET | `/api/prescriptions/me` | Patient |

Prescription creation is subject to appointment eligibility and ownership checks.

### Reviews

| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/reviews` | Patient |
| GET | `/api/reviews/doctor/:doctorId` | Public |

Review creation is restricted to eligible completed appointments.

The public doctor-reviews response includes a `reviewer` object containing only `id`, `name` and `avatarUrl`; it is `null` when the linked user record is unavailable.

### AI Assistant

| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/ai/triage` | Patient |
| POST | `/api/ai/match-doctors` | Patient |

AI triage provides specialty and urgency guidance.

Doctor matching uses available doctor information and patient preferences to produce recommendations.

AI responses are advisory. They do not diagnose, prescribe medication or replace professional medical care.

### Support

| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/support/tickets` | Patient or Doctor |
| GET | `/api/support/tickets/me` | Patient or Doctor |
| GET | `/api/admin/support/tickets` | Admin |
| PATCH | `/api/admin/support/tickets/:id` | Admin |

Supported ticket categories:
- `GENERAL`
- `BILLING`
- `APPOINTMENT`
- `TECHNICAL`
- `OTHER`

Supported ticket statuses:
- `OPEN`
- `IN_PROGRESS`
- `RESOLVED`
- `CLOSED`

Users can list their own tickets. Admins can list tickets, filter them and update their status or reply.

### Admin

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/admin/users` | Admin |
| PATCH | `/api/admin/users/:id/status` | Admin |
| GET | `/api/admin/appointments` | Admin |

### Analytics

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/analytics/operator` | Admin |

Operator analytics supports period and custom date-range filtering.

Revenue represents gross successful payments, filtered by the successful payment timestamp (`paidAt`). Refunds, provider fees, taxes and doctor payouts are not deducted. Patient and approved-doctor overview totals are all-time counts, not period-filtered counts.

## 4. Security Rules

1. Protected routes require a valid authentication cookie.
2. Role checks are performed by the backend.
3. Record ownership must be checked independently.
4. Doctor operations require professional approval.
5. User input is validated before database operations.
6. Sensitive fields are excluded from public responses.
7. Payment webhook signatures must be verified.
8. Medical data must only be returned to authorized users.
9. Production deployments must use HTTPS and protected environment variables.

## 5. Current Limitations

The following features are not included in the current API implementation:

- Email verification.
- Password reset.
- Refresh-token rotation.
- Google OAuth.
- Refund processing.
- Doctor payouts.
- Net revenue accounting.
- Geospatial distance ranking.
- Full MongoDB-backed API integration test coverage.

## 6. Related Documentation

- [API Reference](API_REFERENCE.md)
- [Authentication](AUTHENTICATION.md)
- [Database Design](DATABASE_DESIGN.md)
- [System Architecture](SYSTEM_ARCHITECTURE.md)
- [Payment Flow](PAYMENT_FLOW.md)
- [Development Roadmap](DEVELOPMENT_ROADMAP.md)
- [Implementation Status](IMPLEMENTATION_STATUS.md)