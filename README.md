# AJSOSA Digital Alumni Platform

A secure digital home for the AJSOSA community. Membership identity, association governance, meetings, attendance, finance and alumni engagement are brought together in one institutionally managed platform.

## Product principles

- **Institutional trust:** important records have provenance, an accountable officer and an audit history.
- **Member first:** the public website, member experience and administration tools share one design language.
- **Verifiable by design:** membership and attendance credentials are signed and can be checked without exposing private member data.
- **Configurable governance:** offices, permissions, approval thresholds and dues policies are data, not hard coded assumptions.
- **Accessible and resilient:** responsive layouts, keyboard support, reduced motion and graceful behaviour on slower connections.
- **Portable deployment:** Docker first, PostgreSQL as the system of record and no mandatory hosting provider.

## Current implementation

The `build/foundation` branch contains the public website, custom design system, member and administration workspaces, Better Auth email verification, member application flow, server generated membership numbers, signed membership and attendance credentials, public verification, QR and Code 128 rendering, meeting creation, expiring attendance codes, attendance check in, member register, application approval, dues generation, bank transfer receipt submission, Paystack initialization and signed webhook settlement, finance review and double entry ledger posting.

The administration dashboard, member portal, member register, meeting management, finance review, executive appointment, withdrawal approval and analytics areas use database backed APIs where connected. Member, attendance and payment workbooks can be generated on request. Some sections remain planned or display clearly identified empty states. No real member records, bank destinations or production secrets are seeded.

## Main product areas

| Area | Responsibility |
| --- | --- |
| Public website | Association story, news, events, membership information and credential verification |
| Member portal | Profile, membership identity, dues, attendance, credentials and community |
| Administration | Member applications, graduating sets, meetings, attendance, finance and reports |
| Governance | Officer positions, scoped permissions, approvals, committees and elections |
| Credential service | Signed membership and attendance credentials, QR verification and revocation status |
| Finance | Dues obligations, private receipts, payment review, bank destinations and ledger entries |
| Reporting | Filtered reports, analytics and controlled exports |

## Local development

Requirements: Node.js 26 LTS (26.15.1 or later in the 26.x line), npm and PostgreSQL.

```sh
npm ci
cp .env.example .env.local
npm run db:generate
npm run db:push
npm run dev
```

Set a real local `DATABASE_URL`, `BETTER_AUTH_SECRET`, `ATTENDANCE_CODE_PEPPER` and SMTP configuration in `.env.local`. Email verification requires a working SMTP provider. Membership and attendance credential issuance requires an Ed25519 key pair configured through the credential key environment variables. Receipt submission requires a private S3 compatible bucket.

`npm run db:push` is for local development only. It synchronises the Prisma schema without a migration history. Production migrations must be generated, reviewed and deployed before a live release.

## Docker

Copy the environment template to the Compose environment file:

```sh
cp .env.example .env
docker compose up -d postgres redis clamav
npm ci
npm run db:generate
npm run db:push
docker compose up --build
```

The PostgreSQL and ClamAV ports are bound to loopback for local development; never expose ClamAV port 3310 publicly. The web container, PostgreSQL, Redis and ClamAV run as separate services. Uploaded payment receipts, announcement attachments and event media are staged privately, scanned by ClamAV, then promoted into their approved private prefixes. Run `npm run storage:cleanup` daily in production to remove abandoned, unreferenced and expired quarantined objects. Configure SMTP, credential keys and private object storage before enabling their respective workflows.

## Quality checks

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

GitHub Actions validates the Prisma schema and migrations, generates the Prisma client, runs type checks, unit and browser smoke tests, lints the application, builds the application and container images, and verifies the operational scripts. The dependency refresh workflow upgrades direct dependencies to the latest stable registry releases and only commits its lockfile update after audit, Prisma, type, test, lint and production-build checks pass.

## Documentation

- [Product specification](docs/PRODUCT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Design system](docs/DESIGN-SYSTEM.md)
- [Security baseline](docs/SECURITY.md)
- [Operations guide](docs/OPERATIONS.md)
- [Implementation status](docs/IMPLEMENTATION-STATUS.md)
- [Design and engineering references](docs/REFERENCES.md)

## Security

Never commit credentials, payment keys, private signing keys or real member information. Payment screenshots are not proof of settlement. Paystack settlement is accepted only after the signed webhook matches the stored amount and currency. Attendance codes are server generated, short lived, rate limited and validated against server time. Withdrawal requests use a versioned approval policy and distinct officer signatures; the current build does not transfer funds after approval. Sensitive governance and financial actions require scoped server side authorization and an audit record.

## Licence

Licence selection is pending confirmation from the association. This repository is private.
