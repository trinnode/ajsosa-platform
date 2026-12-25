# AJSOSA Digital Alumni Platform

A secure digital home for AJSOSA. The platform brings membership identity, verifiable credentials, association governance, meetings, attendance, finance, elections and alumni engagement into one coherent system.

## Product principles

- **Institutional trust:** important records have provenance, an owner and an audit history.
- **Member first:** the public website, member experience and administrative tools share one design language.
- **Verifiable by design:** membership and attendance credentials can be checked without exposing private member data.
- **Configurable governance:** rules, approval thresholds, offices and election requirements are data, not hard coded assumptions.
- **Accessible and resilient:** responsive layouts, keyboard support, reduced motion and graceful behaviour on slower connections.
- **Portable deployment:** Docker first, PostgreSQL as the system of record and no mandatory hosting provider.

## Current implementation

The `build/foundation` branch contains the public experience, visual system, responsive member and administration workspace concepts, Docker foundation, Prisma data model, Better Auth integration, email verification delivery, member application endpoint and server side attendance services. Workspace figures are demonstration data only. Payment settlement, full officer assignment workflows, payout execution and elections remain under implementation. Credential signing and membership issuance are implemented but still require key configuration and independent verification tests.

## Product areas

| Area | Responsibility |
| --- | --- |
| Public website | Association story, news, events, membership information and verification |
| Member portal | Profile, membership card, dues, attendance, credentials and community |
| Administration | Members, sets, meetings, attendance, finance, approvals and reports |
| Governance | Offices, permissions, committees, elections and audit trails |
| Credential service | Signed membership and attendance credentials with revocation checks |
| Reporting | Filtered reports, analytics and controlled exports |

## Local development

Requirements: Node.js 22 or later and npm.

```sh
npm install
cp .env.example .env.local
npm run db:generate
npm run db:push
npm run dev
```

Open `http://localhost:3000`.

Quality checks:

```sh
npm run typecheck
npm run lint
npm run build
```

## Docker

```sh
docker compose up --build
```

The production image uses Next.js standalone output. PostgreSQL and Redis are included in Compose. For the current development schema, run the documented database initialisation step before enabling account and member operations. Production migration files and a release migration job are still required before live use.

## Documentation

- [Product specification](docs/PRODUCT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Design system](docs/DESIGN-SYSTEM.md)
- [Security baseline](docs/SECURITY.md)
- [Operations guide](docs/OPERATIONS.md)
- [Design and engineering references](docs/REFERENCES.md)

## Security

Never commit credentials, payment keys, private signing keys or real member information. Payment screenshots are not proof of settlement. Attendance codes must be server generated, short lived and validated against server time. Sensitive governance and financial actions require scoped server side authorization and an audit record.

## Licence

Licence selection is pending confirmation from the association. This repository is private.
