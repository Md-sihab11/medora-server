# Database Design

**Project:** Medora  
**Database:** MongoDB Atlas  
**Driver:** MongoDB Native Driver  
**Phase 05 focus:** User identity, roles and authentication data  
**Status:** Design reference aligned with implemented collections  
**Last updated:** 2026-12-18

## 1. Database Principles

- Use MongoDB Native Driver; no ODM is currently selected.
- Keep identity data separate from medical, appointment and payment data.
- Use MongoDB ObjectId values for document identifiers and references.
- Validate input at the application boundary with Zod.
- Enforce uniqueness and important invariants with database indexes where possible.
- Never store plaintext passwords, JWTs or payment secrets in collections.
- Do not embed a patient's full medical history inside the user document.

The database connection is managed through `src/config/database.ts`. Feature repositories access the connected database through the shared database helper.

## 2. Initial Authentication Collection: `users`

The `users` collection stores the account identity shared by Patients, Doctors and Admins.

### Proposed document

| Field | Type | Required | Notes |
|---|---|---:|---|
| `_id` | ObjectId | Yes | MongoDB document identifier. |
| `name` | string | Yes | Display name. |
| `email` | string | Yes | Trimmed and lowercased before storage. |
| `passwordHash` | string | Yes for password accounts | bcrypt hash only; never plaintext. |
| `role` | enum string | Yes | `PATIENT`, `DOCTOR` or `ADMIN`. |
| `accountStatus` | enum string | Yes | `ACTIVE` or `SUSPENDED`. |
| `emailVerifiedAt` | Date or null | Yes | Null until an email-verification flow is implemented and completed. |
| `createdAt` | Date | Yes | Creation timestamp. |
| `updatedAt` | Date | Yes | Last update timestamp. |
| `lastLoginAt` | Date or null | No | Updated after successful login. |

### Example (illustrative only)

```json
{
  "_id": "ObjectId",
  "name": "Sample Patient",
  "email": "patient@example.com",
  "passwordHash": "<bcrypt-hash>",
  "role": "PATIENT",
  "accountStatus": "ACTIVE",
  "emailVerifiedAt": null,
  "createdAt": "2026-12-17T00:00:00.000Z",
  "updatedAt": "2026-12-17T00:00:00.000Z",
  "lastLoginAt": null
}
```

The example is a shape reference, not a literal document to insert.

## 3. Role and Verification Separation

The user's account role answers **what kind of account is this?** The account status answers **can this account currently sign in and use protected features?** Professional verification answers **is this doctor approved to provide services on the platform?**

These are different concepts:

- `role`: `PATIENT`, `DOCTOR`, `ADMIN`
- `accountStatus`: `ACTIVE`, `SUSPENDED`
- `emailVerifiedAt`: email verification state
- `doctors.verificationStatus`: doctor application state, planned values `PENDING_REVIEW`, `APPROVED`, `REJECTED`

Do not use one generic `isVerified` boolean for all of these states.

## 4. Doctor Profile Collection (implemented)

Doctor-specific professional information belongs in a separate `doctors` collection, not in the general user document.

Proposed core fields:

| Field | Type | Notes |
|---|---|---|
| `_id` | ObjectId | Doctor profile identifier. |
| `userId` | ObjectId | References `users._id`; unique. |
| `verificationStatus` | enum string | Pending review, approved or rejected. |
| `departmentId` | ObjectId | References a department when department module exists. |
| `licenseNumber` | string | Sensitive professional credential; restrict access. |
| `createdAt` | Date | Creation timestamp. |
| `updatedAt` | Date | Last update timestamp. |

This is a preliminary outline only. Full doctor profile, clinic, education, fee and schedule fields will be designed in the Doctor/Clinic phase. License documents and private verification notes must not be exposed in public doctor search responses.

## 5. Current and Deferred Collection Boundaries

The following collections are used by the current backend. Module-specific TypeScript documents define their stored fields.

| Collection | Responsibility | Data access principle |
|---|---|---|
| `patients` | Not currently a separate collection; patient identity is held in `users` | Patient-owned access rules. |
| `doctors` | Professional profile and verification | Public profile fields are separated from private credentials. |
| `departments` | Medical specialties/departments | Read access may be public; writes are restricted. |
| `clinics` | Clinic/location details | Managed by authorized users. |
| `slots` | Doctor availability | Doctor ownership and availability rules enforced. |
| `appointments` | Booking and consultation lifecycle | Patient/doctor relationship and role checks required. |
| `payments` | Gateway transaction records | Restricted to payer, authorized operations and audit workflows. |
| `prescriptions` | Prescriptions and consultation notes | Strict patient/doctor relationship checks. |
| `reviews` | Patient feedback and ratings | Authenticated and appointment-aware rules. |

Medical data must remain in dedicated collections with explicit access checks. Do not grant broad access to all collections merely because a user is a Doctor or Admin.

## 6. Required Indexes

Create and verify indexes as part of database initialization or a controlled index setup process.

| Collection | Index | Purpose |
|---|---|---|
| `users` | `{ email: 1 }` unique | Prevent duplicate accounts, including case-normalized duplicates. |
| `doctors` | `{ userId: 1 }` unique | One doctor profile per user account. |

Implemented repositories also create indexes for slots, active appointments, payment attempts/sessions, prescriptions and reviews. Review each module repository for the exact index names and query patterns.

## 7. Data Integrity Rules

1. Normalize email before every insert and lookup.
2. The unique email index is the final protection against concurrent duplicate registrations.
3. Store `passwordHash`, never a plaintext password.
4. Do not accept `role`, `accountStatus`, `emailVerifiedAt` or doctor verification status from public registration input.
5. Public patient registration assigns `PATIENT` and `ACTIVE` server-side.
6. Doctor verification status is controlled by the Admin workflow.
7. Admin creation/promotion must use a controlled trusted process, never public self-registration.
8. When a user is suspended, authentication middleware must deny protected access.
9. Responses must use explicit public projections/serializers and must not expose password hashes or private verification fields.

## 8. Relationship Strategy

MongoDB references are used for relationships that are independently queried or have their own lifecycle:

- `doctors.userId` → `users._id`
- `appointments.patientId` → `users._id`
- `appointments.doctorId` → `doctors._id`
- `prescriptions.appointmentId` → `appointments._id`

These are planned references; final relationships will be confirmed in each module's database design. The application must validate referenced document ownership and existence because MongoDB does not enforce foreign keys automatically.

## 9. Authentication Data Checklist

- [x] Define TypeScript User and role types.
- [x] Create the `users` collection repository.
- [x] Add the unique normalized-email index.
- [x] Implement password hash storage.
- [x] Implement safe public-user projection.
- [x] Ensure public registration cannot set trusted fields.
- [x] Verify account status during authentication.
- [x] Verify current role from the database for protected requests.
- [x] Add the unique `doctors.userId` index.

**Implementation status:** User, doctor, clinic, department, availability, appointment, payment, prescription and review repositories are implemented. Index creation runs during server startup; live data and concurrency verification remain pending.
