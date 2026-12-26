# Architecture

## Application shape

The application is a Next.js App Router modular monolith written in TypeScript. It keeps the initial deployment understandable while maintaining domain boundaries for membership, credentials, attendance, governance, finance, announcements and elections.

## Project boundaries

- `src/app`: public, member and administration routes, layouts, loading and error boundaries.
- `src/components`: shared visual components and domain workspaces.
- `src/server`: server only business logic, authorisation, credential signing and persistence rules.
- `src/lib`: shared utilities, authentication, Redis, storage and configuration.
- `prisma`: PostgreSQL schema, committed migrations and bootstrap seed.
- `docs`: product, architecture, security, operations and design decisions.

## Domain modules

Identity and membership, graduating sets, signed credentials, meetings, attendance, scoped governance, approvals, finance and ledger, announcements, elections, reporting and audit. Committee/event management, welfare, mentorship, volunteering, projects and notification dispatch remain separate release work.

## Data and infrastructure

PostgreSQL is the system of record. Redis is required for shared rate limiting. Private S3 compatible object storage holds member supplied receipts. SMTP is used for account verification email. The application does not currently depend on a background worker or job queue.

## Security boundaries

Authentication proves account identity. Authorisation checks a permission, scope and active appointment on protected server actions. Payment webhooks are signature checked and idempotent. Attendance codes are random, hashed at rest, scoped to one meeting and checked against server time. Credential signing keys are supplied at runtime and never stored in the database or repository. Public verification returns a strict allowlist. Financial records and governance decisions are audited.

## Attendance transaction

1. Authenticate the member.
2. Load the active session and meeting policy.
3. Validate token, expiry, meeting window, audience, membership eligibility and rate limits.
4. Insert attendance using the unique constraint for member and attendance opportunity.
5. Issue signed attendance evidence for the committed participation record.
6. Record the credential and return the check-in result.

A retry must not create a second attendance record. Replacing a live code revokes the previous session. Credential issuance is currently part of the request workflow; no asynchronous retry worker is configured.

## Finance transaction

A payment intent or manual receipt submission creates a pending payment record and reserves allocations against obligations. Manual verification and provider callbacks are separate, conditional state transitions. Verified payments allocate against obligations and create balanced ledger entries in a database transaction. Failed or rejected payments release their pending allocations.

Withdrawal initiation creates a request and snapshots the applicable approval policy. Signatory decisions are recorded separately and must satisfy the configured threshold. The current application stops at approval; no payout worker or bank transfer integration is enabled.

## Elections and ballot privacy

An election defines its scope, offices, nomination and voting windows and eligibility rules. Candidate nominations are reviewed before voting. Each eligible member can create one participation record. Anonymous ballots and votes are stored separately and have no direct voter foreign key. This reduces ordinary application level linkage but does not provide cryptographic unlinkability against privileged database operators. Results are only published after closure.

## Deployment

The Docker build produces separate web and migration images. Compose starts PostgreSQL and Redis, runs committed Prisma migrations in a one shot migration service, then starts the web service. The browser origin is compiled into public client assets at image build time. Backups of PostgreSQL and private object storage are separate operational responsibilities and restoration must be tested.
