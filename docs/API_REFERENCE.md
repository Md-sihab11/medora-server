# Medora API Reference

Base URL: `http://localhost:5000`

All success responses use `{ success, message, data }`; paginated responses may also include `meta`.

## Authentication and users

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Patient registration |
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

Doctor search query parameters: `q`, `departmentId`, `clinicId`, `minFee`, `maxFee`, `minExperience`, `sort` (`newest`, `fee-low`, `fee-high`, `experience`), `page`, `limit`.

## Availability and appointments

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/availability` | Public |
| POST | `/api/availability` | Approved Doctor |
| GET | `/api/availability/me` | Approved Doctor |\n| PATCH | `/api/availability/:id` | Owning Doctor |\n| DELETE | `/api/availability/:id` | Owning Doctor |
| POST | `/api/appointments` | Patient |
| GET | `/api/appointments/me` | Authenticated Patient/Doctor |
| PATCH | `/api/appointments/:id/status` | Owning Patient may cancel; owning Doctor may complete/cancel |

Availability query parameters: `doctorId`, `clinicId`, `from`, `to`. Slots are explicit start/end intervals. Booking atomically changes a slot from AVAILABLE to BOOKED before creating the appointment.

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

The endpoint suggests specialties and basic urgency navigation only. It does not diagnose or prescribe. Red-flag keywords trigger emergency guidance. Configure optional `GOOGLE_API_KEY` for Gemini; otherwise a basic rule-based fallback is used.

## Admin and analytics

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/admin/users` | Admin |
| PATCH | `/api/admin/users/:id/status` | Admin |\n| GET | `/api/admin/appointments` | Admin |
| GET | `/api/analytics/operator` | Admin |

Operator analytics includes appointment counts, monthly volume, review averages and doctor/patient counts. Revenue is `null` because payment processing is excluded.

## Deliberately excluded

No SSLCommerz initialization, callbacks, IPN/webhook, transaction verification, refunds or revenue accounting are implemented.
