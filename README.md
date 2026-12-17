# Medora Backend

Medora is a modular-monolith healthcare and telemedicine API built with Express 5, TypeScript, and the MongoDB Native Driver.

## Stack

- Node.js + Express 5
- TypeScript (NodeNext / ESM)
- MongoDB Native Driver
- Zod validation
- JWT in HttpOnly cookies + bcryptjs
- Google GenAI (optional API key; rule-based fallback available)

## Setup

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env` and fill in MongoDB, JWT, and client settings.
3. Start development server: `npm run dev`
4. Build: `npm run build`
5. Run schema tests: `npm test`\n6. To create the first Admin account, set `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in `.env`, then run `npm run admin:seed`. The seed command refuses to overwrite an existing email.

## Environment

Required: `MONGODB_URI`, `DB_NAME`, `JWT_SECRET` (minimum 32 characters), `CLIENT_URL`.

Optional: `GOOGLE_API_KEY`. Without it, AI triage uses a conservative rule-based specialty-navigation fallback.

## Implemented API areas

- Authentication and user profiles
- Departments and clinics
- Doctor applications, Admin review, discovery and filters
- Doctor availability slots
- Appointments and cancellation/status workflow
- Prescriptions and consultation notes
- Appointment-verified reviews and doctor ratings
- AI-assisted symptom navigation (not diagnosis)
- Admin user moderation and operator analytics

See [API Reference](docs/API_REFERENCE.md) and [Implementation Status](docs/IMPLEMENTATION_STATUS.md).

## Payment scope

SSLCommerz is intentionally excluded from this implementation. No payment is initialized or verified. Appointment records use `paymentStatus: NOT_INTEGRATED`; analytics does not report revenue.

## Important

This repository contains backend code only. Build, integration, concurrency, privacy, and deployment verification are still required before production use. AI triage is not medical advice and must not replace professional evaluation.
