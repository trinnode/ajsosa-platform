# Operations guide

## Local development

1. Install Node.js 22 or later.
2. Install dependencies with `npm install`.
3. Copy `.env.example` to `.env.local` and configure PostgreSQL, Redis, Better Auth, SMTP, credential signing keys and private object storage.
4. Run `npm run db:generate` to generate the Prisma client.
5. Start PostgreSQL and run `npm run db:deploy` to apply committed migrations. Use `npm run db:migrate` when creating a new migration during development. `npm run db:push` is for disposable local prototypes only.
6. Run `npm run dev`.
7. Open `http://localhost:3000`.

## Quality checks

- `npm run typecheck`
- `npm test`
- `npm run lint`
- `npm run build`
- `npm audit`

The CI workflow runs these checks plus clean PostgreSQL migration tests, runtime route and access control smoke tests, readiness checks against PostgreSQL and Redis, Docker Compose validation and production plus migration image builds. The dependency audit fails on any npm advisory.

## Docker deployment

Set the values in `.env.example` in a private environment file or secret manager. At minimum, configure:

- `POSTGRES_PASSWORD` (use a long randomly generated hexadecimal value so it is safe in the Compose database URL)
- `BETTER_AUTH_SECRET` and the public `BETTER_AUTH_URL`
- `NEXT_PUBLIC_APP_URL` before building the image
- `ATTENDANCE_CODE_PEPPER`
- `CREDENTIAL_SIGNING_KEY_ID`, `CREDENTIAL_PRIVATE_KEY_BASE64` and `CREDENTIAL_PUBLIC_KEY_BASE64`
- SMTP settings for email verification
- Private S3 compatible storage settings for member receipts

Start the stack with `docker compose up --build -d`. Compose runs the committed Prisma migrations in a one shot migration service before the web container starts. PostgreSQL and Redis use persistent volumes. Do not expose the database port publicly.

For Docker deployments, configure `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the private environment file before starting the migration/bootstrap service. The password must be 12–128 characters. The bootstrap creates the account if needed, marks the configured email verified, creates its Better Auth credential, and assigns the System Administrator position and permissions.

For Render, add these server-side environment variables to the AJSOSA web service's Environment settings:

- `ADMIN_EMAIL`: administrator sign-in email.
- `ADMIN_PASSWORD`: administrator password (12–128 characters).
- `ADMIN_NAME` (optional): display name shown in the portal.

The Render container runs migrations and then executes `npm run admin:bootstrap` before starting Next.js. No build command change is required. The bootstrap is safe to rerun during restarts and deployments.

The database migration step runs before the bootstrap. On every deployment, the bootstrap checks the configured password using Better Auth's password verifier. If it is unchanged, it leaves the credential and active sessions alone. If it has changed, it stores a fresh Better Auth password hash and revokes that administrator's existing sessions. If the email changes, it creates/updates the newly configured account and revokes the prior bootstrap administrator's system-admin assignment and sessions. Other manually assigned administrators are not changed.

Changing either credential in Render and redeploying therefore updates the login. Keep both variables server-side only: do not prefix them with `NEXT_PUBLIC_`, put them in source control, or paste them into chat. The bootstrap does not print the password. The same environment variables should be set only for the production deployment, not Preview deployments unless a separate preview administrator is intended.

The seed creates the system administrator role and default withdrawal approval policy; it does not create sample members or financial transactions.

The `NEXT_PUBLIC_APP_URL` value is compiled into browser assets at image build time. The Render Docker image uses the service's current public origin as its build default. The Better Auth browser client now uses the current page origin directly, avoiding a stale host baked into the bundle.

## Readiness and health

`GET /api/health/live` is a lightweight liveness probe and does not call PostgreSQL, Redis, SMTP or ClamAV. Use it to determine whether the web process is responding. `GET /api/health` remains the readiness probe and must pass before routing production traffic.

`GET /api/health` reports database and Redis connectivity plus required authentication, credential signing, email and private storage configuration. A 200 response means those checks are present and the Ed25519 signing pair successfully signs and verifies a health challenge. It does not replace a live SMTP delivery test, S3 upload test, Paystack staging transaction or browser end to end test.

The health endpoint does not reveal secret values. Treat a 503 response as not ready for production traffic.

## Database backups and recovery

Back up PostgreSQL and the private object storage bucket independently. The repository provides a custom format database dump and guarded restore script. With the Compose database running, create a dump with `bash scripts/backup-postgres.sh`. The archive is written under `backups/`, which is excluded from Git. Encrypt the archive before copying it to restricted off-site storage, retain multiple recovery points and test restoration to a separate environment before a production release. Redis is used for rate limiting and should use persistent storage, but it is not the system of record.\n\nTo restore, set `BACKUP_FILE` to the dump path and explicitly confirm the destructive operation: `BACKUP_FILE=backups/ajsosa-postgres-YYYYMMDDTHHMMSSZ.dump CONFIRM_RESTORE=YES bash scripts/restore-postgres.sh`. The script stops the web service, restores the database, applies pending migrations and starts the web service. Run it first in a separate recovery environment and verify `/api/health`, member records, credentials, payment ledger and attendance history. The scripts do not back up S3 receipts; use the storage provider’s versioning or backup facility for that bucket.

Before applying a new migration, take a database backup. Apply migrations with `npm run db:deploy` or the Compose migration service. Do not use `prisma db push` against production. If a database was previously created with `db push`, do not apply the initial migration blindly: compare its schema with the committed baseline, take a verified backup, then mark the initial migration as applied with `prisma migrate resolve --applied 20261226000000_initial` only after confirming that every object in the baseline already exists. For a fresh database, let `migrate deploy` create the schema normally.

## Release checklist

1. Review the pull request and confirm all CI checks pass.
2. Back up the database and private object storage.
3. Deploy to staging and apply migrations.
4. Verify login, email verification, registration, approval, payment submission, Paystack webhook, membership credential issuance, credential revocation and public verification.
5. Test meeting code generation, expiry, rotation, duplicate check in and attendance credential verification.
6. Test online and supervised physical elections with synthetic members, including eligibility, one ballot per member, audit trail, turnout breakdown, results release after closure and independent privacy review.
7. Test role assignment, scoped permissions, withdrawal approvals, report exports and audit records with synthetic accounts.
8. Verify Redis rate limits, SMTP connectivity and controlled test delivery, transactional outbox retries/dead-letter handling, S3 upload/download/copy/tagging, exact-origin CORS, bucket versioning and public-access blocking, and the public HTTPS origin.
9. Confirm rollback and restore procedures.
10. Obtain authorised AJSOSA leadership approval before production activation.

## Known release boundaries

- Withdrawal approval does not transfer funds. Payout execution remains disabled until a payout provider, idempotent transfer workflow, webhook reconciliation and ledger posting have been independently tested.
- Signed credentials are the default. Blockchain NFT issuance is optional and not part of the current release.
- Election, welfare, mentorship, volunteer and committee workflows require their own acceptance and security tests before being used for official association decisions.
- No live production deployment or external payment account has been configured by this repository workflow.

## Logs and monitoring

Next.js request errors are emitted as structured JSON records with a validated request ID, HTTP method, pathname, route context, error name and a bounded error message. Do not add request bodies, cookies, authorization headers, member details or payment data to these logs. Forward stdout/stderr to a restricted log platform, set retention and access policies, and alert on repeated 5xx responses, readiness failures, email worker failures, dead-letter growth, cleanup failures and database/storage capacity. No external APM or error-monitoring provider is configured in this repository yet.

## Incident response

Preserve relevant logs and audit events. Revoke affected credentials and attendance sessions, disable compromised payment routes when required, rotate compromised keys and communicate member impact through an approved channel.

## Transactional email delivery

Application notifications are persisted to the email outbox in the same database transaction as the in-app notification, for verified email addresses only. The worker claims deliveries atomically, retries transient failures with exponential backoff, and moves exhausted deliveries to the `DEAD` state for operator review. Run one bounded batch with `npm run email:deliver`. The repository builds a dedicated `email-worker` Docker target. When the app is deployed, run it as a private Railway cron service on a five-minute schedule, attached to the same private network as PostgreSQL and configured with the SMTP secrets. The `email-outbox.yml` GitHub workflow is manual-only and requires explicit YES confirmation for one bounded batch; it is an operator fallback, not the recommended production scheduler. The manually triggered `smtp-delivery-contract.yml` workflow first verifies SMTP authentication, then sends one test message only when the operator explicitly selects YES and supplies an inbox they control. The compiled `email-worker` Docker target is ready for a private Railway cron service; no production worker service is currently deployed. Monitor failed and dead-letter counts; do not log message bodies or recipient addresses. SMTP connection verification does not prove inbox delivery: send a controlled test to an address owned by the release operator and inspect provider delivery/bounce events before launch.

The `email-outbox.yml` workflow requires explicit YES confirmation and skips execution when its required secrets are absent. Configure `DATABASE_URL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM` as GitHub Actions secrets only if using GitHub Actions as the scheduler. The SMTP delivery contract additionally requires those SMTP secrets but does not need database access. Add `SMTP_SECURE` and `NEXT_PUBLIC_APP_URL` where applicable. Monitor workflow failures and dead-letter counts.

## Private receipt storage

Configure an S3 compatible bucket with private access. Set `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` in the deployment secret store.

For Cloudflare R2, configure bucket CORS for the exact AJSOSA web origins. Allow `PUT`, allow the `Content-Type` request header, expose `ETag` if upload verification needs it, and set an appropriate preflight cache lifetime. Do not make the receipts bucket public. Presigned URLs are bearer credentials and should remain short lived.

Example CORS policy to adapt to the actual production domain:

```json
[
  {
    "AllowedOrigins": ["https://ajsosa.example.org"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

The application currently limits receipt submissions to JPEG, PNG and PDF files up to five megabytes. Verify the configured bucket CORS and upload signature with a real staging file before enabling member submissions.

## Election operations and assurance

Expired elections are closed by the private maintenance worker and by the authorised election management view. Closure and its audit event commit together; public results reads do not mutate election state. Review [ELECTION-SECURITY-REVIEW.md](./ELECTION-SECURITY-REVIEW.md) before any official election. The document records the current ballot privacy trust model, physical ballot custody limitations, independent review requirements and mandatory pre-election test matrix. The current ballot records are not end-to-end encrypted or independently verifiable; do not describe the platform as a cryptographically verifiable voting system.

## S3 release contract

The manual `s3-release-contract.yml` workflow or `npm run storage:contract` verifies bucket versioning, all four public-access-block controls, exact-origin CORS for PUT/GET and Content-Type, and isolated put/head/get/copy/tag/delete operations. It requires explicit operator confirmation and uses only a unique key under `release-validation/`; it does not enumerate or modify member objects. Run it against a staging bucket first. A successful contract test does not replace a separate provider backup and restore rehearsal.

## Redis

Redis is required for production request rate limits. The Compose stack starts Redis and passes `REDIS_URL=redis://redis:6379` to the web service. Protected attendance and payment operations fail closed if production Redis is unavailable. The health endpoint also checks Redis connectivity.


## Uploaded content scanning and retention

Uploaded announcement and event files are written to `staging/content/<user-id>/`; payment receipts are written to `staging/receipts/<member-id>/`. A file is not attached to a record or served to a visitor until the server has checked its declared size, stored MIME type and file signature, scanned the bytes with ClamAV, and promoted a clean object into the matching private approved prefix (`private/content/` or `private/receipts/`).

The ClamAV daemon is a private service pinned to the 1.5 feature release. In Docker Compose the web service connects to `clamav:3310`; the host mapping is bound to loopback only for local development. Never publish port 3310 to the public internet or allow untrusted workloads to reach it. The clamd TCP protocol has no authentication or transport encryption, so keep it on a trusted private network. ClamAV is memory intensive: plan for approximately 4 GiB of RAM for the scanner service and allow time for its signature database to load before readiness checks pass. Docker Compose and CI use the official image health check and its startup grace period rather than a shorter custom probe.

The upload path fails closed. If ClamAV is unavailable, times out, or returns an unexpected response, the application refuses to attach the file. A detected threat is moved to the private `quarantine/content/` or `quarantine/receipts/` prefix and is never attached to an announcement, event or payment. Do not create public download links for quarantine objects. Review quarantined objects only through a restricted incident-response process.

The repository includes a GitHub Actions workflow that runs the cleanup daily at 03:17 UTC and can also be started manually. Configure the repository secrets `DATABASE_URL`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` before enabling it; optional `S3_REGION` and `S3_FORCE_PATH_STYLE` can also be supplied. The workflow deliberately skips cleanup while required secrets are absent. For a non-GitHub scheduler, run `npm run storage:cleanup` daily with the same database and S3 credentials as the application. It removes:
- Unattached staging uploads older than 24 hours.
- Unreferenced approved content and receipt objects older than 24 hours, after checking payment, announcement and event records.
- Quarantined content and receipt objects older than 30 days.

The cleanup job is safe to rerun. Monitor its exit status and alert on failures. Configure additional bucket lifecycle rules for the `staging/content/` and `staging/receipts/` prefixes as backstops, not as the only cleanup mechanism. If bucket versioning is enabled, also configure noncurrent-version expiration for these temporary prefixes. Keep a retention policy for quarantine aligned with the association's incident-response and privacy requirements.

Before production, verify that the configured S3-compatible provider supports object copy, delete, list and object tags. Test clean images, clean PDFs, the standard EICAR antivirus test file for both receipt and content paths, scanner-unavailable behaviour, and cleanup against a disposable bucket. Never test malware samples against real member data or a production bucket.
