# Medora Assignment Requirements

**Source:** Assignment-10_CAT_0001. **Submitted brand:** Medora (assignment working name: CareSync).  
**Repositories:** `Md-sihab11/medora-clients`, `Md-sihab11/medora-server`.

## Mandatory submission
| Requirement | Status | Evidence / remaining check |
|---|---|---|
| 20 meaningful frontend / 12 backend commits | Implemented | Existing histories exceed thresholds |
| README with live URLs, test accounts, setup and features | Implemented | Seed accounts into evaluation DB |
| Environment-based secrets | Implemented | DB/JWT/Stripe/Google/Gemini keys server-side |
| Responsive design, spacing, typography and cards | Code implemented | Browser walkthrough remains |
| No Lorem Ipsum or native browser alerts | Implemented by source audit | Custom dialogs/toasts |
| Live Vercel/Render, deep-link and private refresh stability | Partially verified | Final route/504/404 sweep pending |

## Navbar and footer
- [x] Medora logo, specialist discovery, clinics/departments, How It Works, AI Assistant.
- [x] Signed-out Sign In/Sign Up and authenticated role-based dashboards.
- [x] Patient, Doctor/Operator and Admin navigation; logout and profile.
- [x] Disclaimer, copyright, quick links and X mark.
- [ ] Real project-owned social profile URLs are not supplied.

## Authentication
- [x] Patient registration; Patient/Doctor role intent; login role selection.
- [x] Google OAuth state + PKCE.
- [x] JWT HttpOnly cookie, RBAC, ownership checks, active account checks.
- [x] API-side password length/uppercase/lowercase validation.
- [x] Admin provisioned from environment only.
- [ ] Live Google OAuth depends on Google Cloud and Render callback settings being correct.

## Public pages
- [x] Animated hero with doctor/specialty and city search.
- [x] Backend-driven featured doctors, departments and ratings.
- [x] Doctor catalog with compound filters, sorting and pagination.
- [x] Doctor detail, qualifications, clinic locations, ratings and booking slots.
- [x] Four-step How It Works, trust metrics and feedback.
- [x] About vision/mission, clinical standards, credential process and active clinic directory.
- [ ] Named medical advisors and partner agreements require real identities/affiliation evidence.
- [x] Public contact form, support tickets, clinic phone contacts, address map and emergency 999.
- [ ] A central platform support hotline requires a verified number.
- [x] Profile management and ImgBB photo upload.

## Patient dashboard
- [x] Appointment list, statuses and safe cancellation.
- [x] Payment history and PDF receipts based on backend-confirmed paid payments.
- [x] Prescription history.
- [x] Saved specialists/wishlist.

## Doctor / Operator dashboard
- [x] Create/edit/delete future available slots, each with fee and In-Person/Online mode.
- [x] Server-side Doctor identity and assigned clinic check.
- [x] Collision lock and atomic reservation.
- [x] Queue, attendance, appointment progress, completed visit history and consultation notes.
- [x] Digital prescription creation.
- [x] Aggregation analytics for appointments, monthly volume, gross revenue and per-doctor ratings.
- [ ] Online mode does not yet create a video room or embedded video conference.

## Admin dashboard
- [x] Licence/certificate evidence, Doctor approve/reject.
- [x] User suspend/reactivate and Patient/Doctor role changes; Admin cannot be self-assigned.
- [x] Departments/clinics, appointments, transactions and support.
- [x] Guest contact enquiry inbox with status and saved reply.
- [x] Global analytics for activity, doctors, departments, ratings and gross payment totals.

## Payment and AI
- [x] Stripe Checkout, persisted attempts, signed webhook and success/fail/cancel routes.
- [ ] Live Stripe sandbox/webhook configuration remains to be checked.
- [x] Gemini AI assistant/triage and specialist matching with safety copy/fallback.
- [ ] Live Gemini key response remains to be checked.

## Mandatory technical challenges
| Challenge | Code implementation | Live verification |
|---|---|---|
| MongoDB aggregation `$match/$group/$project`, monthly volume, revenue and per-doctor ratings | `GET /api/analytics/operator` (Admin global, Doctor scoped) | DB integration pending |
| Collision/double-booking prevention | lock, overlap checks, atomic reservation, unique active slot | concurrency test pending |
| JWT role middleware / 401/403 | cookie JWT + authenticate/authorize/ownership guards | integration pending |
| Compound filters + sort + `.skip()` / `.limit()` | department, clinic/city, fee, experience and search | integration pending |

## Optional distinction
- [x] Persistent light/dark theme.
- [x] PDF payment receipt with appointment, licence, fee and confirmed payment.
- [x] Saved specialist wishlist.

## Remaining real-world dependencies
Do not invent advisors, partner agreements, hotline numbers, social profiles or video conferencing provider. Those need project-owner data/accounts. A fully verified handoff also requires seeding all three test roles in the target DB, current builds passing, role-by-role live tests, Stripe/Google/Gemini/ImgBB checks and a full route-refresh sweep.
