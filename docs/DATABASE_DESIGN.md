# Database Design

**Project:** Medora Healthcare Platform  
**Database:** MongoDB Atlas  
**Driver:** MongoDB Native Driver  
**Last updated:** 2026-12-21

## 1. Database Principles

- MongoDB Native Driver is used for database operations.
- MongoDB ObjectId is used for document identifiers and references.
- Zod validates incoming API data.
- Important uniqueness and query constraints are enforced through indexes.
- Passwords are stored as hashes, never as plaintext.
- Sensitive medical and payment data must remain protected.
- Repositories manage database access for their respective modules.

The database connection is managed by `src/config/database.ts`.

## 2. Main Collections

| Collection | Responsibility |
|---|---|
| `users` | Patient, Doctor and Admin account identity |
| `doctors` | Professional doctor profiles and verification |
| `departments` | Medical departments and specialties |
| `clinics` | Clinic details and locations |
| `slots` | Doctor availability slots |
| `availability_locks` | Per-doctor availability write coordination |
| `appointments` | Appointment booking and lifecycle |
| `payments` | Payment attempts and payment status |
| `prescriptions` | Prescription and consultation information |
| `reviews` | Patient reviews and doctor ratings |
| `support_tickets` | Patient/Doctor support requests and Admin replies |

There is no separate `patients` collection in the current design. Patient account identity is stored in `users`.

## 3. Users Collection

The `users` collection stores shared account information.

| Field | Type | Description |
|---|---|---|
| `_id` | ObjectId | User identifier |
| `name` | string | Display name |
| `email` | string | Normalized email |
| `passwordHash` | string | bcrypt password hash |
| `role` | string | `PATIENT`, `DOCTOR`, `ADMIN` |
| `accountStatus` | string | Account status |
| `createdAt` | Date | Creation time |
| `updatedAt` | Date | Last update |
| `lastLoginAt` | Date/null | Last successful login |

Profile fields may include phone, bio and avatar URL. The `avatarUrl` is the shared profile image for Patient, Doctor and Admin accounts. Doctor cards obtain their image from the linked user's `avatarUrl`; do not duplicate the image on the doctor document.

Never expose `passwordHash` through API responses.

## 4. Doctors Collection

The `doctors` collection stores professional information separately from account identity.

Important fields include:

- `userId`: reference to the corresponding user.
- `departmentId`: medical department reference.
- `clinicIds`: assigned clinic references.
- `verificationStatus`: professional approval state.
- Professional qualifications and experience.
- Consultation fee and profile information.
- Professional credentials and other restricted information.

Doctor account role and professional approval are separate concepts.

Doctor-only operational features require the appropriate account role and an approved doctor profile.

## 5. Departments and Clinics

### Departments

Stores medical specialties and department information.

Typical data includes:
- Name
- Slug
- Description
- Optional `imageUrl` for department card artwork
- Active status
- Creation and update timestamps

### Clinics

Stores clinic information, including:
- Name
- Address
- City
- Contact information
- Optional `logoUrl` and `coverImageUrl`
- Active status
- Creation and update timestamps

The upload endpoint stores images with ImgBB and returns HTTPS URLs. Save those URLs in the relevant user, department or clinic image fields. Slots, appointments, payments, prescriptions, reviews and support tickets do not need independent image fields in the current MVP.

Only authorized Admin operations should create or modify these records.

## 6. Availability Collections

### `slots`

Stores doctor availability.

Important fields:

| Field | Type |
|---|---|
| `_id` | ObjectId |
| `doctorId` | ObjectId |
| `clinicId` | ObjectId |
| `startAt` | Date |
| `endAt` | Date |
| `status` | string |
| `createdAt` | Date |
| `updatedAt` | Date |

The slot status includes availability and booking state.

### `availability_locks`

Coordinates availability writes for a doctor.

| Field | Type | Description |
|---|---|---|
| `_id` | ObjectId | Lock document identifier |
| `doctorId` | ObjectId | Doctor whose availability is locked |
| `token` | string | Unique lock ownership token |
| `leaseUntil` | Date | Lock expiration time |

The repository uses a unique doctor index and a lease-based locking mechanism.

The current implementation uses a 60-second lease. Live multi-instance concurrency behavior still requires integration testing.

## 7. Appointments Collection

Stores appointment bookings and their lifecycle.

Appointment relationships include:
- Patient user reference
- Doctor profile reference
- Slot reference
- Appointment status
- Payment status
- Consultation and timestamp information

The backend validates slot availability and ownership before booking.

Booking uses an atomic slot-status update to prevent multiple successful reservations of the same slot.

## 8. Payments Collection

Stores payment records associated with appointments.

Important data includes:
- Appointment reference
- Patient reference
- Amount and currency
- Payment status
- Payment attempt information
- Provider session information
- Creation and update timestamps
- Successful payment timestamp

Stripe credentials and secrets must never be stored in ordinary payment documents.

The backend calculates the amount from server-side appointment data.

Payment success is confirmed through a verified Stripe webhook, not a browser redirect.

## 9. Prescriptions Collection

Stores prescriptions created by authorized doctors.

Access must be restricted to the relevant patient and authorized doctor relationship.

Prescription data must not be exposed through public doctor or appointment endpoints.

## 10. Reviews Collection

Stores patient reviews for eligible completed appointments.

The system enforces one review per completed appointment and uses review data to calculate doctor rating information.

## 11. Support Tickets Collection

The `support_tickets` collection stores support requests.

| Field | Type | Description |
|---|---|---|
| `_id` | ObjectId | Ticket identifier |
| `userId` | ObjectId | Ticket owner |
| `subject` | string | Ticket subject |
| `category` | string | Ticket category |
| `message` | string | User message |
| `appointmentId` | ObjectId/null | Optional appointment reference |
| `status` | string | Ticket status |
| `adminReply` | string/null | Admin response |
| `repliedBy` | ObjectId/null | Admin user reference |
| `repliedAt` | Date/null | Reply timestamp |
| `createdAt` | Date | Creation timestamp |
| `updatedAt` | Date | Last update |

Supported categories:
- `GENERAL`
- `BILLING`
- `APPOINTMENT`
- `TECHNICAL`
- `OTHER`

Supported statuses:
- `OPEN`
- `IN_PROGRESS`
- `RESOLVED`
- `CLOSED`

Users can view their own tickets. Admins can list and update tickets.

## 12. Database Indexes

The repositories create indexes during server initialization.

Known important indexes include:

| Collection | Index | Purpose |
|---|---|---|
| `users` | Unique normalized email | Prevent duplicate accounts |
| `doctors` | Unique `userId` | One doctor profile per user |
| `slots` | Unique `doctorId` + `startAt` | Prevent duplicate doctor slot starts |
| `slots` | `clinicId` + `status` + `startAt` | Availability search |
| `slots` | `doctorId` + `startAt` + `endAt` | Doctor time-range queries |
| `availability_locks` | Unique `doctorId` | One lock document per doctor |
| `support_tickets` | `userId` + `createdAt` | User ticket history |
| `support_tickets` | `status` + `createdAt` | Admin status filtering |
| `support_tickets` | `category` + `createdAt` | Admin category filtering |

Other module repositories create their own indexes for appointments, payments, prescriptions and reviews.

## 13. Data Integrity Rules

1. Normalize email before storage and lookup.
2. Never store plaintext passwords.
3. Public registration cannot assign an Admin or Doctor role.
4. Doctor approval is controlled by Admin operations.
5. Validate referenced document existence and ownership in application logic.
6. Appointment booking must validate slot availability.
7. Payment amounts must be calculated by the backend.
8. Payment success requires a verified provider event.
9. Users must only access their own private records unless explicitly authorized.
10. Never expose sensitive credentials or medical information in public responses.

## 14. Implementation Notes

The database repositories and index initialization are implemented in the backend.

A passing TypeScript build or schema test suite does not prove:
- Live MongoDB index creation.
- Historical data compatibility.
- Concurrent booking correctness.
- Multi-instance lock behavior.
- Medical-data access correctness.

These require database-backed integration and deployment verification.