# Medora API Reference

**Local:** `http://localhost:5000`  
**Production:** `https://medora-server-b7vc.onrender.com`

Authentication uses a JWT HttpOnly cookie. Browser calls include credentials. Responses use the standard Medora envelope.

## Health and authentication
| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/` | Public | API welcome |
| GET | `/health` | Public | API + MongoDB ping |
| POST | `/api/auth/register` | Public | Patient registration |
| POST | `/api/auth/login` | Public | Login with optional role validation |
| POST | `/api/auth/logout` | Authenticated | Clear session |
| GET | `/api/auth/me` | Authenticated | Current user |
| GET | `/api/auth/google` | Public | Start Google OAuth (state + PKCE) |
| GET | `/api/auth/google/callback` | Public | OAuth callback |
| GET/PATCH | `/api/users/me` | Authenticated | Read/update own profile |

Public registration creates Patient users. Doctor approval is a separate application and verification workflow. Admin accounts are provisioned with environment variables.

## Uploads, catalogue and doctors
| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/uploads/image` | Authenticated | ImgBB image upload |
| GET | `/api/departments` | Public | List departments |
| POST/PATCH | `/api/departments[/:id]` | Admin | Manage departments |
| GET | `/api/clinics` | Public | List clinics |
| POST/PATCH | `/api/clinics[/:id]` | Admin | Manage clinics |
| GET | `/api/doctors` | Public | Search approved Doctors |
| GET | `/api/doctors/:id` | Public | Doctor detail |
| POST | `/api/doctors/apply` | Patient | Apply with credential evidence |
| GET | `/api/doctors/me` | Doctor | Own Doctor profile |
| GET | `/api/admin/doctors/pending` | Admin | Pending applications |
| PATCH | `/api/admin/doctors/:id/review` | Admin | Approve/reject |

Doctor search accepts `q`, `departmentId`, `clinicId`, `city`, `minFee`, `maxFee`, `minExperience`, `maxExperience`, `sort`, `page`, `limit`. Results are sorted and paginated on the server. Supported image uploads are limited to 5 MB.

## Availability and appointments
| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/availability` | Doctor | Create slot with fee/mode |
| GET | `/api/availability/me` | Doctor | Own slots |
| PATCH | `/api/availability/:id` | Doctor | Edit future available slot |
| DELETE | `/api/availability/:id` | Doctor | Delete future available slot |
| POST | `/api/appointments` | Patient | Atomically reserve a slot |
| GET | `/api/appointments/me` | Patient/Doctor | Own appointments / Doctor queue |
| PATCH | `/api/appointments/:id/status` | Patient/Doctor | Cancel eligible booking or advance Doctor visit |
| PATCH | `/api/appointments/:id/attendance` | Doctor | Mark PRESENT / NO_SHOW |
| PATCH | `/api/appointments/:id/notes` | Doctor | Save consultation notes |

Slots accept clinic, start/end, optional fee and `IN_PERSON` / `ONLINE` mode. Doctor identity and clinic assignment are validated server-side. Appointment states are `BOOKED` (displayed as Confirmed), `IN_PROGRESS`, `COMPLETED`, `CANCELLED`; attendance is separately recorded.

## Prescriptions, reviews and AI
| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/prescriptions` | Doctor | Issue a prescription |
| GET | `/api/prescriptions/me` | Patient | Own prescriptions |
| GET | `/api/reviews/doctor/:doctorId` | Public | Ratings/reviews |
| POST | `/api/reviews` | Patient | Review eligible completed appointment |
| POST | `/api/ai/chat` | Patient | Health assistant |
| POST | `/api/ai/triage` | Patient | Initial triage |
| POST | `/api/ai/match-doctors` | Patient | Specialist matching |

AI output is advisory, not a diagnosis.

## Payments, analytics, favourites and contact
| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/payments/checkout` | Patient | Stripe Checkout |
| GET | `/api/payments/appointment/:appointmentId` | Patient owner | Payment state |
| GET | `/api/payments/appointment/:appointmentId/receipt` | Patient owner | Paid receipt details |
| POST | `/api/payments/webhook` | Stripe signature | Finalize payment |
| GET | `/api/analytics/operator` | Admin/Doctor | Platform / Doctor-scoped analytics |
| GET/POST/DELETE | `/api/favorites[/:doctorId]` | Patient | Saved specialists |
| POST | `/api/contact/messages` | Public | Public contact enquiry |
| GET | `/api/admin/contact-messages` | Admin | List contact enquiries |
| PATCH | `/api/admin/contact-messages/:id` | Admin | Update status/reply |
| POST | `/api/support/tickets` | Patient/Doctor | Create support ticket |

Analytics accept `period=7d|30d|90d|12m|all` or custom `from`+`to`. Aggregations include monthly volume, department totals, top doctors, per-doctor ratings and gross successful payments. Doctor requests are scoped to their own data. Revenue excludes refunds, fees, taxes and payouts. Public contact replies are stored but email delivery is not configured.
