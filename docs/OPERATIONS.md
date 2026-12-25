# Operations guide

## Local development

1. Install Node.js 22 or later.
2. Install dependencies with npm.
3. Copy `.env.example` to `.env.local`.
4. Run `npm run dev`.
5. Open `http://localhost:3000`.

## Quality checks

- `npm run typecheck`
- `npm run lint`
- `npm run build`

## Docker

Build and run the public experience with:

```sh
docker compose up --build
```

The production image uses Next.js standalone output. Database and worker services will be added when the backend foundation lands.

## Release checklist

- Review migration plan and backup status.
- Run type, lint and build checks.
- Review environment variables and secret access.
- Verify health checks.
- Deploy to a staging environment.
- Test registration, credentials, attendance and payment flows with synthetic records.
- Confirm webhook signatures and payout safeguards.
- Verify restore procedure and rollback plan.
- Obtain authorised association sign off before production launch.

## Incident response

Preserve relevant logs and audit events. Disable affected credentials, attendance sessions or payment routes when required. Rotate compromised keys. Communicate member impact through an approved channel. Do not delete evidence during investigation.
