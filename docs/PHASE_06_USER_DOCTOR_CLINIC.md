# Phase 06 – User, Doctor & Clinic Management

**Project:** Medora  
**Phase:** 06  
**Status:** Design approved for incremental implementation  
**Backend only:** Express.js 5 + TypeScript + MongoDB Native Driver  
**Last updated:** 2026-12-17

## 1. Scope and implementation order

This phase is backend-only. No frontend application or UI is part of this repository.

Implement and verify in this order:
1. User profile read/update.
2. Department collection, public listing and controlled admin management.
3. Clinic collection and controlled management.
4. Doctor application/profile submission.
5. Admin review and approval/rejection workflow.
6. Doctor approval guard for future doctor-only operations.

Do not begin the next sub-feature until the current one has been implemented and reviewed. API checks can be run later as a consolidated verification pass, but security-sensitive flows must be covered before the phase is marked complete.

## 2. User profile

- Authenticated users may read their own public account profile.
- A user may update their own display name and other explicitly allowed non-sensitive profile fields only.
- A user may update their own `avatarUrl` using an HTTPS URL returned by the authenticated ImgBB upload endpoint.
- A user must not update their own email, role, account status, password hash, email verification state or timestamps through the general profile endpoint.
- Validate request bodies with Zod and reject unknown fields.
- Never return password hashes or internal authentication data.

## 3. Departments

Proposed collection: `departments`.

Fields:
- `_id: ObjectId`
- `name: string`
- `slug: string` (normalized, unique)
- `description: string`
- `imageUrl: string | null` (optional department card image)
- `isActive: boolean`
- `createdAt: Date`
- `updatedAt: Date`

Rules:
- Department image URLs must use HTTPS and should be sourced from the authenticated image upload endpoint.
- Public department responses include `imageUrl`.
- Public users may list active departments.
- Only Admin may create, update or deactivate departments.
- Department slugs must be unique.
- Do not hard-delete a department that is referenced by doctor profiles.

## 4. Clinics

Proposed collection: `clinics`.

Fields:
- `_id: ObjectId`
- `name: string`
- `description: string`
- `address: string`
- `city: string`
- `phone: string`
- `logoUrl: string | null` (optional)
- `coverImageUrl: string | null` (optional)
- `isActive: boolean`
- `createdBy: ObjectId`
- `createdAt: Date`
- `updatedAt: Date`

Rules:
- Clinic creation and management are restricted to Admin in the initial MVP.
- Public read access returns only active clinic information.
- Validate all fields and use explicit public serializers.

## 5. Doctor application and professional profile

Proposed collection: `doctors`.

Fields:
- `_id: ObjectId`
- `userId: ObjectId` (unique reference to users)
- `departmentId: ObjectId`
- `clinicIds: ObjectId[]`
- `qualifications: string[]`
- `experienceYears: number`
- `consultationFee: number`
- `bio: string`
- `licenseNumber: string` (private credential)
- `verificationStatus: PENDING_REVIEW | APPROVED | REJECTED`
- `verificationNote: string | null` (private admin note)
- `createdAt: Date`
- `updatedAt: Date`
- `reviewedAt: Date | null`
- `reviewedBy: ObjectId | null`

Rules:
- An authenticated Patient may submit one doctor application for their own account. The server changes the user's role to DOCTOR only as part of the controlled application workflow, after validating that no doctor profile already exists.
- A newly submitted profile always starts as PENDING_REVIEW. Client input cannot set verificationStatus, reviewedAt, reviewedBy or verificationNote.
- Submission must validate that the referenced department and clinics exist and are active.
- Only Admin may approve or reject an application.
- Approval/rejection must record reviewer, timestamp and optional private note.
- Rejected applications cannot use doctor-only operational routes. Resubmission policy will be defined before adding a resubmission endpoint.
- Future doctor-only routes must require role DOCTOR and a doctor profile with verificationStatus APPROVED.
- Public doctor data includes the linked user's `avatarUrl` and must never expose licenseNumber or verificationNote.
- Doctor images are stored once on the linked user document, not duplicated on the doctor document.

## 6. Authorization and privacy

- Use `authenticate` before all protected routes.
- Use `authorize(ADMIN)` for department/clinic administration and doctor application review.
- Enforce ownership in services, not only by role.
- Never accept userId, role, accountStatus or review fields from an untrusted client when the server can derive them from the authenticated request.
- Do not expose private doctor credentials in public listing or profile responses.
- Medical records are out of scope for this phase and must remain in dedicated collections.

## 7. Planned API contracts

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/api/users/me` | Authenticated | Read own profile |
| PATCH | `/api/users/me` | Authenticated | Update allowed profile fields |
| GET | `/api/departments` | Public | List active departments |
| POST | `/api/departments` | Admin | Create department |
| PATCH | `/api/departments/:id` | Admin | Update/deactivate department |
| GET | `/api/clinics` | Public | List active clinics |
| POST | `/api/clinics` | Admin | Create clinic |
| PATCH | `/api/clinics/:id` | Admin | Update/deactivate clinic |
| POST | `/api/doctors/apply` | Authenticated Patient | Submit doctor application |
| GET | `/api/doctors/me` | Authenticated Doctor | Read own doctor application/profile |
| GET | `/api/admin/doctors/pending` | Admin | List pending applications |
| PATCH | `/api/admin/doctors/:id/review` | Admin | Approve/reject application |

## 8. Acceptance criteria

- [ ] Profile endpoints only modify explicitly allowed fields.
- [ ] Department and clinic public listing hides inactive records.
- [ ] Only Admin can manage departments and clinics.
- [ ] Doctor application creates PENDING_REVIEW status server-side.
- [ ] Applicant cannot self-approve or set reviewer fields.
- [ ] Admin review records reviewer and timestamp.
- [ ] Public doctor serializer excludes private credentials and notes.
- [ ] Doctor operational access requires both DOCTOR role and APPROVED profile.
- [ ] Unique indexes and reference validation are implemented.
- [ ] Build and API/security tests pass before marking Phase 06 complete.

## 9. Explicitly out of scope

- Frontend/UI.
- Doctor scheduling and slots (Phase 08).
- Appointment booking (Phase 09).
- Payment, prescriptions, reviews and AI.
- Public doctor search/filtering (Phase 07).
- Email verification delivery and password reset.
