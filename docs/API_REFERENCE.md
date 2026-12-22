
# Medora API Reference

**Base URL (local):** `http://localhost:5000`

All API responses use a standard success/error response structure. Authentication is cookie-based. Browser requests must include credentials.

## 1. Health

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/` | Public | API welcome response |
| GET | `/health` | Public | Check API and MongoDB connectivity |

## 2. Authentication and Users

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Register a patient |
| POST | `/api/auth/login` | Public | Login |
| POST | `/api/auth/logout` | Authenticated | Clear authentication cookie |
| GET | `/api/auth/me` | Authenticated | Get current user |
| GET | `/api/users/me` | Authenticated | Get own profile |
| PATCH | `/api/users/me` | Authenticated | Update own profile |

Registration assigns the PATIENT role server-side. Clients cannot assign their own role or account status.

## 3. Image Uploads

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/uploads/image` | Authenticated | Upload a JPEG, PNG, WebP or GIF image to ImgBB |

Send `imageBase64`, `mimeType` and optional `fileName` as JSON. Images are limited to 5 MB. The response returns `imageUrl`, `displayUrl` and `thumbnailUrl`. Save the returned `imageUrl` in the relevant profile or clinic field. Configure `IMGBB_API_KEY` on the server.

## 4. Departments and Clinics

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/api/departments` | Public | List departments |
| POST | `/api/departments` | Admin | Create department |
| PATCH | `/api/departments/:id` | Admin | Update department |
| GET | `/api/clinics` | Public | List clinics |
| POST | `/api/clinics` | Admin | Create clinic |
| PATCH | `/api/clinics/:id` | Admin | Update clinic |

Clinic creation requires HTTPS `logoUrl` and `coverImageUrl`; updates may replace them but cannot clear them. Department creation requires HTTPS `imageUrl`; updates may replace it but cannot clear it. Doctor applications require an HTTPS `avatarUrl` on the linked user, and admin approval checks it again. Profile updates cannot clear an avatar. Doctor search responses include `avatarUrl` from the linked user profile.

## 5. Doctors

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/api/doctors` | Public | Search and browse approved doctors |
| POST | `/api/doctors/apply` | Patient | Submit doctor application |
| GET | `/api/doctors/me` | Doctor | Get own doctor profile |
| GET | `/api/admin/doctors/pending` | Admin | List pending applications |
| PATCH | `/api/admin/doctors/:id/review` | Admin | Approve or reject application |

### Doctor Search Query Parameters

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
| `limit` | Results per page, maximum 50 |

Example:

`GET /api/doctors?q=heart&city=Dhaka&minFee=500&maxFee=2000&sort=fee-low&page=1&limit=10`

## 6. Availability

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/api/availability` | Public | Search available slots |
| POST | `/api/availability` | Doctor | Create availability slot |
| GET | `/api/availability/me` | Doctor | List own slots |
| PATCH | `/api/availability/:id` | Doctor | Update own slot |
| DELETE | `/api/availability/:id` | Doctor | Remove own slot |

Search parameters include `doctorId`, `clinicId`, `from` and `to`.

Only the owning doctor can manage their slots. Slot creation and updates validate time intervals and prevent overlapping availability.

## 7. Appointments

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/appointments` | Patient | Book an available slot |
| GET | `/api/appointments/me` | Patient or Doctor | View own appointments |
| PATCH | `/api/appointments/:id/status` | Patient or Doctor | Change appointment status |

Booking uses a server-controlled slot reference. The backend validates availability, ownership and appointment rules.

`GET /api/appointments/me` returns each appointment with its existing fields plus `patient: { id, name, avatarUrl }` (or `null` if the linked user record is unavailable). The patient object contains only the public profile fields needed for appointment cards.

Supported status updates are `COMPLETED` and `CANCELLED`, subject to ownership and payment rules.

## 8. Payments

Payment functionality requires both `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/payments/checkout` | Patient, own appointment | Create or resume Stripe Checkout |
| GET | `/api/payments/appointment/:appointmentId` | Patient, own appointment | Read payment status |
| POST | `/api/payments/webhook` | Stripe signature | Verify payment events |
| GET | `/api/admin/payments` | Admin | List and filter payments |
| GET | `/api/admin/payments/:id` | Admin | Get payment details |

Admin payment listing supports pagination and available filters such as payment status, patient, appointment and date range.

The backend calculates payment amounts from appointment data. A frontend success redirect is not proof of payment. Only a verified Stripe webhook can confirm successful payment.

See [Payment Flow](PAYMENT_FLOW.md).

## 9. Prescriptions and Reviews

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/prescriptions` | Approved Doctor | Create prescription for an eligible appointment |
| GET | `/api/prescriptions/me` | Patient | View own prescriptions |
| POST | `/api/reviews` | Patient | Review an eligible completed appointment |
| GET | `/api/reviews/doctor/:doctorId` | Public | View doctor reviews |

Prescription and review creation enforce appointment ownership and eligibility rules.

`GET /api/reviews/doctor/:doctorId` returns the aggregate `rating` and each review's `id`, `rating`, `comment`, `createdAt`, and `reviewer: { id, name, avatarUrl }` (or `null` if the linked user record is unavailable).

## 10. AI Assistant

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/ai/triage` | Patient | Symptom-based specialty and urgency navigation |
| POST | `/api/ai/match-doctors` | Patient | Match doctors using department and preference filters |

Doctor matching accepts department names and optional preferences such as city, maximum fee, minimum experience and result limit.

AI responses are advisory. They do not diagnose conditions, prescribe medicines or replace professional medical evaluation. Emergency symptoms require immediate professional care.

`GOOGLE_API_KEY` enables Gemini-backed triage. A rule-based fallback is available when the key is not configured.

## 11. Support Tickets

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/support/tickets` | Patient or Doctor | Create support ticket |
| GET | `/api/support/tickets/me` | Patient or Doctor | List own support tickets |
| GET | `/api/admin/support/tickets` | Admin | List all support tickets |
| PATCH | `/api/admin/support/tickets/:id` | Admin | Update ticket status or reply |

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

## 12. Admin and Analytics

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/api/admin/users` | Admin | List users |
| PATCH | `/api/admin/users/:id/status` | Admin | Update user account status |
| GET | `/api/admin/appointments` | Admin | List appointments |
| GET | `/api/analytics/operator` | Admin | View operator analytics |

Analytics supports date-range filtering and reports appointment activity, patient registrations, monthly trends, review statistics and successful payment revenue.

Revenue figures represent gross successful payments. Refunds, payment-provider fees, taxes and doctor payouts are not deducted.

## 13. Authentication and Security

- Authentication uses JWTs stored in HttpOnly cookies.
- Browser clients must send credentialed requests.
- Protected routes require authentication.
- Role-based routes enforce PATIENT, DOCTOR or ADMIN access.
- Record ownership is checked by the backend.
- Public request data is validated using Zod.
- Sensitive fields must not be exposed in public responses.
- Production deployments must use HTTPS and secure environment variables.

## 14. Current Scope Limitations

The following features are not currently included:

- Email verification
- Password reset
- Refresh-token rotation
- Google OAuth
- Refund processing
- Doctor payouts
- Net revenue accounting
- Geospatial distance-based doctor ranking
- MongoDB-backed API integration test coverage

A passing schema test suite does not prove database integration, concurrent booking behavior, payment settlement or production deployment readiness.
