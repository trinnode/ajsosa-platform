# AJSOSA Digital Alumni Platform

A secure digital operating environment for the AJSOSA community. Membership identity, association governance, meetings, attendance, finance and alumni engagement are managed through a public website, member portal and permission-controlled administration workspace.

## Product principles

- **Institutional trust:** important records have provenance, accountable officers and an audit history.
- **Member first:** public, member and administration experiences share one design system.
- **Verifiable identity:** membership and attendance credentials are signed and can be checked without exposing private member data.
- **Scoped governance:** active appointments and permissions determine which association-wide or graduating-set actions an officer can perform.
- **Accessible and resilient:** responsive layouts, keyboard support, reduced motion and explicit loading, error and empty states.
- **Portable deployment:** Docker, PostgreSQL and Redis; no hosting provider is mandatory.

## Implemented product areas

- Public association website, public announcements and credential verification.
- Member applications, configurable registration fields, approval, membership numbering and signed membership credentials.
- Member portal with membership card, attendance history, payments and dues, credential gallery, graduating-set activity, opt-in directory, announcements, elections and in-app notifications.
- Association-wide and graduating-set meetings with time-limited attendance codes, dynamic QR check-in, duplicate prevention and signed attendance evidence.
- Permission-controlled administration for members, registration fields, graduating sets, meetings, attendance, credentials, finance, withdrawals, elections, announcements, governance and reporting. Officer navigation and dashboard metrics are filtered by active appointment permissions; sensitive metrics are restricted to association or authorised graduating-set scope.
- Announcement drafting, publishing and archiving with public, all-member and graduating-set audiences. Publishing authority is checked against the relevant association or graduating-set permission scope.
- Paystack payment initialization, signed webhook settlement, manual payment review, reconciliation and double-entry ledger posting.
- Executive positions, scoped appointments, approval policies and audited governance actions.
- Analytics, Excel exports, audit history, Docker images and database migrations.

See [Implementation status](docs/IMPLEMENTATION-STATUS.md) for the precise boundary between implemented workflows and release requirements. A feature is not production-ready merely because its page or API exists.

## Local development

Requirements: Node.js 22 or later, npm 10 and PostgreSQL.

```sh
npm install
cp .env.example .env.local
npm run db:generate
npm run db:push
npm run dev
```

Configure a local `DATABASE_URL`, `BETTER_AUTH_SECRET`, `ATTENDANCE_CODE_PEPPER` and SMTP settings in `.env.local`. Email verification requires a working SMTP provider. Credential issuance requires an Ed25519 key pair. Receipt submission requires a private S3-compatible bucket. Redis is used for rate limiting and runtime coordination.

`npm run db:push` is for local development only. Production environments must apply reviewed migrations using `npm run db:deploy`. Do not use `db:push` against production.

## Docker

```sh
cp .env.example .env
docker compose up --build
```

Review `docker-compose.yml` and `.env.example` before deployment. Use strong unique secrets, persistent database and object-storage volumes, private networking for data services, TLS at the edge and a tested backup schedule. Do not expose PostgreSQL or Redis publicly.

## Quality checks

```sh
npm run db:generate
npm run typecheck
npm run lint
npm test
npm run build
```

The GitHub Actions workflow performs dependency auditing, migration and schema validation, tests, static checks, production builds and container validation. Check the workflow run for the exact commit before merging.

## Documentation

- [Product specification](docs/PRODUCT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Design system](docs/DESIGN-SYSTEM.md)
- [Security baseline](docs/SECURITY.md)
- [Operations guide](docs/OPERATIONS.md)
- [Implementation status](docs/IMPLEMENTATION-STATUS.md)
- [Design and engineering references](docs/REFERENCES.md)

## Production release boundary

Before real member data or association money is used, complete the release checks in `docs/IMPLEMENTATION-STATUS.md`. In particular: configure and verify SMTP, Paystack and private object storage; test webhook replay and provider reconciliation; generate and protect production signing keys; run browser end-to-end and accessibility tests; obtain an independent election security review; configure monitoring and incident response; and rehearse encrypted backups and restores.

The current withdrawal workflow records approvals but does not transfer funds. Election ballot separation is not cryptographic unlinkability from privileged database operators. Membership and attendance certificates are currently printable from authenticated pages; server-generated PDF and bulk archive workflows remain future work.

## Licence

Licence selection is pending confirmation from the association. This repository is private.
