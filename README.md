# Medora Server

Express 5 + TypeScript + MongoDB backend for **Medora**, a role-based specialist booking and telehealth platform.

## Live application
- Frontend: https://medora-client-one.vercel.app
- Backend: https://medora-server-b7vc.onrender.com
- Health: https://medora-server-b7vc.onrender.com/health

## Assignment demo credentials

| Role | Email | Password | Provision |
|---|---|---|---|
| Admin | `admin@caresync.com` | `Admin@1234` | Configure `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, run `npm run admin:seed` |
| Doctor | `demo.arif.cardiology@medora.test` | `Demo@1234` | Run `npm run demo:seed` |
| Patient | `demo.patient@medora.test` | `Demo@1234` | Run `npm run demo:patient` |

These are test-only accounts. The seeders do not overwrite an existing Admin or Patient password. Confirm the accounts have been seeded in the database connected to the evaluation deployment. Never use demo accounts in production.

The Doctor seeder creates ten approved sample specialists and future slots. It requires at least one active clinic; add HTTPS images to demo-created departments where needed.

## Features
- JWT HttpOnly cookie auth, Patient/Doctor/Admin roles, role-aware auth and Google OAuth.
- Doctor applications with licence/certificate evidence and Admin verification.
- Compound specialist search, filtering, sorting and pagination.
- Availability slots with per-slot fee/mode, overlap lock, edits and atomic booking.
- Appointment check-in, In Progress/Completed/Cancelled, attendance, history and consultation notes.
- Stripe Checkout, signed webhook, payment history and verified PDF receipt data.
- Admin users/catalogue/transactions/analytics/support/contact inbox.
- Doctor-specific revenue/rating analytics, AI triage and specialist matching.
- Patient saved-specialist wishlist and public contact enquiries.

## Tech stack
Node.js 24, Express 5, TypeScript ESM, MongoDB Native Driver, Zod, JWT, bcryptjs, Stripe, Google GenAI, ImgBB, Helmet and CORS.

## Local setup
1. Install: `npm ci`.
2. Copy `.env.example` to `.env`. Set `MONGODB_URI`, `DB_NAME`, a unique `JWT_SECRET` (32+ characters) and `CLIENT_URL=http://localhost:3000`. Add Google, Gemini, ImgBB and Stripe provider keys only when needed.
3. For a fresh Admin, set `ADMIN_NAME=Medora Admin`, `ADMIN_EMAIL=admin@caresync.com`, `ADMIN_PASSWORD=Admin@1234`, then run `npm run admin:seed`.
4. Start API: `npm run dev`.
5. After adding an active clinic, run `npm run demo:seed` and `npm run demo:patient`.
6. Check `GET /health` for MongoDB connectivity.

## Scripts
| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | TypeScript build |
| `npm start` | Run compiled API |
| `npm test` | Domain schema unit tests |
| `npm run admin:seed` | Provision Admin from environment |
| `npm run demo:seed` | Seed Doctors and future slots |
| `npm run demo:patient` | Seed Patient account |

## Documentation
`docs/REQUIREMENTS.md`, `API_REFERENCE.md`, `ARCHITECTURE.md`, `DB_SCHEMA.md`, `AUTH_FLOW.md`, `PAYMENT_FLOW.md`, `IMPLEMENTATION_STATUS.md`.

## Security and verification
Never commit `.env`, MongoDB/JWT/Stripe/Google secrets. Admin privileges are seeded server-side only. Payment is finalized by the signed Stripe webhook, not the browser redirect. Receipt data is returned only for a paid appointment owned by the Patient. CI runs dependency install, npm audit, TypeScript build and schema tests. Schema tests are not a replacement for live DB, concurrency, OAuth, Stripe or deployment verification.
