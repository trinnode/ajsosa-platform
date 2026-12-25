# Architecture

## Application shape
The initial implementation uses a Next.js App Router application with TypeScript. The product begins as a modular monolith, keeping deployment understandable while preserving domain boundaries.

## Planned workspace
- `src/app`: routes, layouts, loading and error boundaries.
- `src/components`: shared visual components.
- `src/features`: domain specific user interfaces and application services.
- `src/server`: server only business logic, authorization and persistence.
- `src/lib`: shared utilities, validation and configuration.
- `prisma`: database schema and migrations.
- `docs`: product, architecture, security, operations and design decisions.

## Domain modules
Identity and membership, credentials, governance, approvals, meetings, attendance, participation, finance, treasury, elections, communication, reporting and audit.

## Data
PostgreSQL is the system of record. Redis is reserved for short lived cache, rate limits and background job coordination. Object storage holds private member supplied documents and generated files.

## Security boundaries
Authentication proves account identity. Authorization checks a permission, scope and active assignment on every protected server action. Payment webhooks are signature checked and idempotent. Attendance codes are high entropy, hashed at rest, scoped to a meeting and checked against server time. Credential signing keys never live in the database or source repository. Public verification returns a strict allowlist. Financial records and governance decisions are append only.

## Attendance transaction
1. Authenticate the member.
2. Load the active session and meeting policy.
3. Validate token, expiry, audience, eligibility and rate limits.
4. Insert attendance using a unique constraint for member and attendance opportunity.
5. Commit the attendance record.
6. Enqueue credential generation and notification.
7. Generate and sign evidence from the committed record.
8. Record credential issuance and update derived summaries.

Credential generation failure must not erase valid attendance. A retryable job can finish the evidence later.

## Finance transaction
A payment intent or manual receipt submission creates a pending payment record. Verification is separate. Provider callbacks are verified and idempotent. Verified payments allocate against obligations and create balanced ledger entries in a transaction.

Withdrawal initiation creates a request and snapshots the applicable approval policy. Signatory decisions are recorded separately. The payout worker executes only after the threshold and all policy constraints pass. Provider idempotency keys prevent duplicate payouts.

## Deployment
Docker images are immutable release artefacts. Production requires application, PostgreSQL, Redis, object storage and a reverse proxy. Database migrations run as an explicit release step. Backups are encrypted and restoration is tested regularly.
