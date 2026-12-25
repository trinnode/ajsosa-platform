# Architecture

## Application shape

The first implementation uses a Next.js App Router application with TypeScript. The product is organised as a modular monolith initially. This keeps deployment and operations understandable while preserving clear domain boundaries that can be extracted later if scale requires it.

## Planned workspace

- `src/app`: routes, layouts, loading and error boundaries.
- `src/components`: shared visual components.
- `src/features`: domain specific user interfaces and application services.
- `src/server`: server only business logic, authorization and persistence.
- `src/lib`: shared utilities, validation and configuration.
- `src/styles`: design tokens and visual primitives.
- `prisma`: database schema and migrations.
- `docs`: product, architecture, security, operations and design decisions.

## Domain modules

Identity and membership, credentials, governance, approvals, meetings, attendance, participation, finance, treasury, elections, communication, reporting and audit.

Modules own their validation and business rules. Cross module changes are coordinated through explicit application services and transactional boundaries.

## Data

PostgreSQL is the system of record. Redis is reserved for short lived cache, rate limits and background job coordination. Object storage holds member supplied documents and generated files. Sensitive objects are private by default and delivered through short lived authorised URLs.

## Security boundaries

- Authentication proves account identity.
- Authorization checks a permission, scope and active assignment on every protected server action.
- Member supplied content is treated as untrusted input.
- Payment webhooks are signature checked and idempotent.
- Attendance codes are high entropy, hashed at rest, scoped to a meeting and checked against server time.
- Credential signing keys never live in the database or source repository.
- Public verification uses opaque random tokens and returns a strict allowlist of fields.
- Financial records and governance decisions are append only.
- Exports are generated server side, permission checked and logged.
- Secrets are injected through the deployment environment or a secret manager.

## Attendance transaction

1. Authenticate the member.
2. Load the active session and meeting policy.
3. Validate token, expiry, audience, member eligibility and rate limits.
4. Insert attendance using a unique constraint for member and attendance opportunity.
5. Commit the attendance record.
6. Enqueue credential generation and notification.
7. Generate and sign evidence from the committed record.
8. Record credential issuance and update derived summaries.

Credential generation failure must not erase valid attendance. A retryable job can finish the evidence later.

## Finance transaction

A payment intent or manual receipt submission creates a pending payment record. Verification is a distinct action. Provider callbacks are verified and idempotent. Verified payments allocate against one or more obligations and create balanced ledger entries in a database transaction.

Withdrawal initiation creates a request and snapshots the applicable approval policy. Each authorised signatory decision is recorded separately. The payout worker executes only after the threshold is met and all policy constraints pass. Provider idempotency keys prevent duplicate payouts.

## Deployment

Docker images are immutable release artefacts. The production stack requires application, PostgreSQL, Redis, object storage and a reverse proxy. Database migrations run as an explicit release step. Backups are encrypted and restoration is tested regularly.
