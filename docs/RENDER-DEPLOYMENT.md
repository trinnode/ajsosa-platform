# AJSOSA Render deployment

This Blueprint is a temporary evaluation deployment using Render's free resources.

## Free-tier constraints

- Render Free Postgres expires after 30 days. Export and migrate the database before expiration.
- Free Key Value has 25 MB and no persistence. It is used for rate-limit counters only, not as the system of record.
- Free web services sleep when idle and have limited CPU/RAM.
- Free plans do not provide a continuously running background worker or scheduled cron service.
- File uploads require private S3-compatible object storage and ClamAV. Those credentials/services are intentionally not fabricated or exposed; upload endpoints should return a controlled service-unavailable response until provisioned.
- Email verification and notifications require SMTP credentials. Account creation cannot complete its email-verification flow until SMTP is configured.
- Online payments require Paystack credentials.

## Deployment behavior

The Docker image runs `prisma migrate deploy` before starting the standalone Next.js server. The Render health check uses `/api/health/live` so optional integrations do not make the web process fail its liveness probe. The detailed `/api/health` endpoint reports missing integrations separately.

## Required next configuration

Set SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD and SMTP_FROM; set S3_ENDPOINT, S3_REGION, S3_FORCE_PATH_STYLE, S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY; deploy a private ClamAV service and set CLAMD_HOST/CLAMD_PORT; set INITIAL_ADMIN_EMAIL only after the administrator account has been created and verified. Configure PAYSTACK_SECRET_KEY and PAYSTACK_CALLBACK_URL only when online payments are enabled.

Never store production secrets in Git.
