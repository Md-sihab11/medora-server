
# Medora Backend

Medora is a modular-monolith healthcare and telemedicine API built with Express 5, TypeScript, and the MongoDB Native Driver.

## Technology Stack

- Node.js and Express 5
- TypeScript with NodeNext / ESM
- MongoDB Native Driver
- Zod request validation
- JWT authentication using HttpOnly cookies
- bcryptjs password hashing
- Stripe-hosted Checkout
- Google GenAI for optional AI-assisted symptom navigation

## Local Development Setup

### Requirements

- Node.js
- MongoDB database
- npm

### Installation

```bash
npm install
```

Create your environment file:

```bash
cp .env.example .env
```

Configure the required environment variables.

Start the development server:

```bash
npm run dev
```

Build the project:

```bash
npm run build
```

Run unit tests:

```bash
npm test
```

## Environment Variables

### Required

| Variable | Description |
|---|---|
| `NODE_ENV` | Application environment |
| `PORT` | API server port |
| `MONGODB_URI` | MongoDB connection URI |
| `DB_NAME` | MongoDB database name |
| `JWT_SECRET` | JWT signing secret, minimum 32 characters |
| `JWT_EXPIRES_IN` | JWT expiration |
| `CLIENT_URL` | Frontend origin |

### Optional

| Variable | Description |
|---|---|
| `GOOGLE_API_KEY` | Enables Gemini-backed AI triage |\n| `IMGBB_API_KEY` | Enables authenticated image uploads to ImgBB |
| `STRIPE_SECRET_KEY` | Stripe secret API key |
| `STRIPE_PUBLISHABLE_KEY` | Optional Stripe publishable key |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret |
| `ADMIN_NAME` | Initial Admin name |
| `ADMIN_EMAIL` | Initial Admin email |
| `ADMIN_PASSWORD` | Initial Admin password |

Stripe Checkout requires both `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`.

Never commit `.env` or production credentials.

## Admin Account Setup

Configure the Admin environment variables and run:

```bash
npm run admin:seed
```

The seed command creates the initial Admin account and refuses to overwrite an existing email.

## Implemented Modules

### Authentication and User Management

- Patient registration and login
- Logout and current-user retrieval
- JWT authentication using HttpOnly cookies
- Role-based authorization
- Profile retrieval and updates\n- Patient and doctor avatar URLs (HTTPS); doctor avatars cannot be cleared through profile updates

### Departments and Clinics

- Department management with required card images
- Clinic management with required logo and cover images
- Active department and clinic discovery

### Doctor Management

- Doctor applications require a professional profile photo and image-complete department/clinics
- Admin approval and rejection re-checks the doctor profile photo
- Doctor profile management
- Public doctor search
- Department and clinic filters
- City, consultation fee and experience filters
- Sorting and pagination

### Image Uploads\n\n- Authenticated image upload endpoint backed by ImgBB\n- JPEG, PNG, WebP and GIF validation\n- 5 MB upload limit\n- Returns original and thumbnail image URLs\n\n### Availability and Appointments

- Doctor availability management
- Slot creation, update and deletion
- Slot-overlap protection
- Appointment booking
- Appointment status management
- Availability concurrency protection

### Payments

- Stripe Checkout
- Payment attempt management
- Webhook signature verification
- Payment status tracking
- Admin payment listing and details
- Payment-related analytics

### Prescriptions and Reviews

- Doctor prescription creation
- Patient prescription retrieval
- Appointment-based review validation
- Doctor rating aggregation

### AI Features

- Symptom-based specialty navigation
- Emergency keyword handling
- AI-assisted doctor matching
- Rule-based fallback when Gemini is unavailable

AI features provide navigation assistance only. They do not diagnose conditions or prescribe treatment.

### Support System

- Patient and doctor support ticket creation
- Personal support ticket listing
- Admin ticket management
- Ticket status updates and replies

### Admin and Analytics

- User management
- Appointment listing
- Payment management
- Support ticket management
- Operator analytics
- Date-range reporting

## API Documentation

- [API Reference](docs/API_REFERENCE.md)
- [Documentation Index](docs/README.md)
- [Payment Flow](docs/PAYMENT_FLOW.md)
- [Implementation Status](docs/IMPLEMENTATION_STATUS.md)
- [System Architecture](docs/SYSTEM_ARCHITECTURE.md)
- [Database Design](docs/DATABASE_DESIGN.md)
- [Authentication](docs/AUTHENTICATION.md)
- [Development Roadmap](docs/DEVELOPMENT_ROADMAP.md)

## Health Check

```http
GET /health
```

Checks API availability and MongoDB connectivity.

## Security

- HttpOnly authentication cookies
- Role-based access control
- Server-side ownership validation
- Zod request validation
- Helmet security headers
- CORS configuration
- Request-origin verification
- Bounded JSON request bodies
- Signed Stripe webhook verification

## Known Limitations

- Email verification
- Password reset
- Refresh-token rotation
- Google OAuth
- Doctor resubmission after rejection
- Refund processing
- Doctor payouts
- Net revenue accounting
- Geospatial distance-based doctor search

MongoDB-backed integration tests, production payment verification and deployment verification remain separate from schema unit tests.

## Development Workflow

Before finalizing changes:

```bash
npm test
npm run build
```

Then perform API integration checks, database verification and payment-provider test-mode verification.

Do not consider the application production-ready solely because the TypeScript build and schema tests pass.
