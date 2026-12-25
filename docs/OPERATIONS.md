# Operations guide

## Local development
1. Install Node.js 22 or later.
2. Install dependencies with npm.
3. Copy `.env.example` to `.env.local`.
4. Run `npm run db:generate` to generate the Prisma client.
5. Start PostgreSQL and run `npm run db:push` for local development only. This synchronises the current schema without creating a migration history.
6. Run `npm run dev`.
5. Open `http://localhost:3000`.

## Quality checks
- `npm run typecheck`
- `npm run lint`
- `npm run build`

## Docker
Build and run the public experience with `docker compose up --build`. Database and worker services will be added with the backend foundation.

## Release checklist
Review migrations and backup status. Run type, lint and build checks. Verify secrets. Deploy to staging. Test with synthetic records. Confirm webhook signatures and payout safeguards. Verify restore and rollback plans. Obtain authorised association sign off before production launch.

## Incident response
Preserve relevant logs and audit events. Disable affected credentials, attendance sessions or payment routes when required. Rotate compromised keys. Communicate member impact through an approved channel.
