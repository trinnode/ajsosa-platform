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

## Private receipt storage

Configure an S3 compatible bucket with private access. Set `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` in the deployment secret store.

For Cloudflare R2, configure bucket CORS for the exact AJSOSA web origins. Allow `PUT` and `GET` only where required, allow the `Content-Type` request header, expose `ETag` if upload verification needs it, and set an appropriate preflight cache lifetime. Do not make the receipts bucket public. Presigned URLs are bearer credentials and should remain short lived.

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

## Redis

Redis is required for production request rate limits. The Compose stack starts Redis and passes `REDIS_URL=redis://redis:6379` to the web service. For local development, run the Compose Redis service or provide a compatible Redis URL. Protected attendance and payment operations fail closed in production if Redis is unavailable.
