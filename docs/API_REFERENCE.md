# Medora API Reference

Local base URL: `http://localhost:5000`

Success responses use `{ success, message, data }`. Paginated endpoints may also return `meta`. Authentication is cookie-based; browser requests must include credentials.

## Health

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/` | Public | API welcome response |
| GET | `/health` | Public | API and MongoDB ping |

## Authentication and users

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Register a patient |
| POST | `/api/auth/login` | Public | Login |
| POST | `/api/auth/logout` | Authenticated | Clear auth cookie |
| GET | `/api/auth/me` | Authenticated | Current user |
| GET | `/api/users/me` | Authenticated | Own profile |
| PATCH | `/api/users/me` | Authenticated | Update own allowed profile fields |

## Departments and clinics

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/departments` | Public |
| POST | `/api/departments` | Admin |
| PATCH | `/api/departments/:id` | Admin |
| GET | `/api/clinics` | Public |
| POST | `/api/clinics` | Admin |
| PATCH | `/api/clinics/:id` | Admin |

## Doctors

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/doctors` | Public |
| POST | `/api/doctors/apply` | Patient |
| GET | `/api/doctors/me` | Doctor |
| GET | `/api/admin/doctors/pending` | Admin |
| PATCH | `/api/admin/doctors/:id/review` | Admin |

Doctor search parameters: `q`, `departmentId`, `clinicId`, `minFee`, `maxFee`, `minExperience`, `sort` (`newest`, `fee-low`, `fee-high`, `experience`), `page`, and `limit`.

## Availability and appointments

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/availability` | Public |
| POST | `/api/availability` | Approved Doctor |
| GET | `/api/availability/me` | Approved Doctor |
| PATCH | `/api/availability/:id` | Owning Doctor |
| DELETE | `/api/availability/:id` | Owning Doctor |
| POST | `/api/appointments` | Patient |
| GET | `/api/appointments/me` | Patient or Doctor |
| PATCH | `/api/appointments/:id/status` | Owning Patient may cancel; owning Doctor may complete or cancel subject to payment rules |

Availability parameters: `doctorId`, `clinicId`, `from`, and `to`. Booking atomically reserves an AVAILABLE slot before inserting an appointment.

## Payments

Payment routes require both `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`. If Stripe is not configured, the other API modules remain available and checkout returns HTTP 503.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/payments/checkout` | Patient, own appointment | Create or resume hosted Checkout |
| GET | `/api/payments/appointment/:appointmentId` | Patient, own appointment | Read server-confirmed payment status |
| POST | `/api/payments/webhook` | Stripe signature | Verify Checkout events and update payment |

The webhook uses the raw request body and verifies `stripe-signature`. A frontend success URL is not proof of payment. Only a verified webhook marks a payment paid. See [Payment Flow](PAYMENT_FLOW.md).

## Prescriptions and reviews

| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/prescriptions` | Approved Doctor, own completed appointment |
| GET | `/api/prescriptions/me` | Patient |
| POST | `/api/reviews` | Patient, own completed appointment |
| GET | `/api/reviews/doctor/:doctorId` | Public |

A completed appointment can have at most one prescription and one review.

## AI

| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/ai/triage` | Patient |

The endpoint suggests specialties and basic urgency navigation only. It does not diagnose or prescribe. Emergency keywords trigger immediate-care guidance. Configure optional `GOOGLE_API_KEY` for Gemini; otherwise a rule-based fallback is used.

## Admin and analytics

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/admin/users` | Admin |
| PATCH | `/api/admin/users/:id/status` | Admin |
| GET | `/api/admin/appointments` | Admin |
| GET | `/api/analytics/operator` | Admin |

Operator analytics includes appointments, monthly volume, review averages, patient/doctor counts and gross successfully captured payments. Refunds, fees and payouts are not deducted.

## Not included

Email verification, password reset, refresh-token rotation, Google OAuth, doctor resubmission after rejection, refunds, doctor payouts, and net revenue accounting are outside the current scope.
