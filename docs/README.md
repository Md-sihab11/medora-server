# Documentation Index

This folder contains the current Medora backend design and operating notes.

- [System Architecture](SYSTEM_ARCHITECTURE.md): application structure, request flow and security boundaries.
- [Database Design](DATABASE_DESIGN.md): MongoDB collections, references and indexes.
- [Authentication](AUTHENTICATION.md): JWT cookie flow, account roles and access control.
- [API Reference](API_REFERENCE.md): endpoint methods, access rules and request purposes.
- [Payment Flow](PAYMENT_FLOW.md): Stripe Checkout setup, webhook verification and retry behavior.
- [Development Roadmap](DEVELOPMENT_ROADMAP.md): implemented modules, deferred scope and verification steps.
- [Implementation Status](IMPLEMENTATION_STATUS.md): current code inventory and deployment checklist.

The implementation status and roadmap are maintained as code evolves. A checked code item does not imply that its live MongoDB, payment-provider, integration-test or production-deployment behavior has been verified.
