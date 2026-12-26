# Security and privacy baseline

## Identity and access

Authentication uses Better Auth with email verification. Production deployments must use HTTPS, a strong secret, a correct public origin and secure HTTP only cookies. Authorization is enforced server side through active appointments and scoped permissions. Never trust a role name, member ID or permission supplied by the browser.

Sensitive governance operations use conditional state transitions and database transactions. Role creation, appointments and revocations cannot grant or remove permissions beyond the actor's own authority. Administrative exports, membership changes, credential revocation, payment review and governance decisions create audit records.

## Member privacy

Public credential verification exposes only signed credential claims and validity state. It does not expose email, phone, home address, date of birth, receipt images or private documents. The member directory is opt in. Email and phone visibility require separate member consent and are returned only to authenticated active members. Other profile fields do not have independent visibility controls and must not be added to directory responses without a privacy review.

Membership status changes affect public membership credential validity. Historical attendance credentials remain verifiable as records of past participation, unless individually revoked.

## Attendance

Attendance codes are random, hashed at rest, bound to one meeting and one session, and checked against server time. Replacing a live code revokes previous sessions. Check in is restricted by membership, meeting scope, meeting start/end time and duplicate constraints. Committee and event scopes fail closed until their eligibility records are implemented.

## Credentials

Use Ed25519 signing. Keep private signing keys outside the database and source control. Publish public keys with key identifiers. Support rotation, revocation and historical verification. A QR code is not a security control by itself.

The health endpoint signs and verifies a challenge using the configured key pair. It confirms that the key pair works, not that the key has been stored in an HSM or secret manager. Those operational controls remain the deployer's responsibility.

## Elections

Election participation records are stored separately from anonymous ballot and vote records. The database schema contains no direct voter-to-ballot relation, and the vote endpoint does not write the member identity into the ballot audit record. This is application-level separation, not cryptographic unlinkability against a privileged database operator or infrastructure administrator. Election results are withheld until closure.

Do not use the election module for a binding official election until independent threat modelling, privacy review, observer procedures, secret ballot testing, audit and recount procedures, and authorised association acceptance have been completed.

## Payments and withdrawals

Verify provider webhook signatures and idempotency. A screenshot is not settlement evidence. Separate payment submission from verification. Use a double entry ledger. Require the configured approval threshold before payout execution. The current build does not execute payouts.

## Files and exports

Validate file type and size, store objects privately outside the web root and serve them through short lived authorised links. Payment receipts, announcement attachments and event media are uploaded to private staging prefixes, checked for MIME and file signature, scanned by ClamAV, and promoted only after a clean result. Infected or signature-invalid files are moved into private quarantine prefixes and are never attached to payments, public pages or member content. Scanner outages and timeouts fail closed. Generate exports after permission checks and record export actor, filters and time. Event attendee CSV exports are limited to the officer's event scope, omit contact details, escape CSV fields and neutralise spreadsheet formula prefixes; each export is recorded in the audit log. Officer cancellation of an event registration rechecks the event scope inside a serializable transaction, records the action, notifies the affected member and promotes the oldest waitlisted registration when a confirmed place is released.

## Operations

Server request failures are written as structured JSON with a request correlation ID and route context. Keep log access restricted, redact personal and authentication data, and apply retention limits. Centralised alerting is an operator deployment responsibility until an approved monitoring provider is configured.

Transactional notification emails are written to a durable outbox only for verified addresses. Workers claim jobs with conditional updates, retry transient SMTP failures with capped backoff, and retain exhausted jobs in a dead-letter state. Review dead-letter records through a restricted operator process; do not expose message bodies, addresses or SMTP responses in general application logs. SMTP credentials must be stored only in the deployment secret manager.

Use TLS, security headers, dependency updates, shared rate limits, encrypted backups and tested restore procedures. Keep production secrets out of source control. The readiness endpoint checks database and Redis connectivity, the active ClamAV daemon and the presence of critical configuration; it does not replace live provider tests or penetration testing.

## Credential key setup

Generate an Ed25519 key pair outside the repository and keep the private key in a secret manager:

```sh
openssl genpkey -algorithm ED25519 -out ajsosa-credential-private.pem
openssl pkey -in ajsosa-credential-private.pem -outform DER | base64 -w0
openssl pkey -in ajsosa-credential-private.pem -pubout -outform DER | base64 -w0
```

Set the first encoded value as `CREDENTIAL_PRIVATE_KEY_BASE64`, the second as `CREDENTIAL_PUBLIC_KEY_BASE64`, and set a unique `CREDENTIAL_SIGNING_KEY_ID`. Retain old public keys in `CREDENTIAL_PUBLIC_KEYS_JSON` during rotation so previously issued credentials remain verifiable. Never commit the PEM files or encoded private key.

## First administrator and credential rotation

The deployment bootstrap accepts `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and optional `ADMIN_NAME` as server-only environment variables. It creates the configured account when absent, uses Better Auth's own scrypt password hashing, and assigns the System Administrator position. On later deployments it compares the supplied password with the stored credential; only a changed password is re-hashed and saved, and all existing sessions for that account are revoked. A changed bootstrap email replaces the previous bootstrap account's system-admin assignment and revokes its sessions. Never expose these variables to client-side code or logs. Restrict their use to the production deployment environment.

## Abuse controls

- Attendance check in attempts are limited to ten per member and meeting within five minutes. Attendance session generation is limited to five per officer per hour.
- Receipt upload URL creation is limited to ten requests per member per hour. Manual and online payment starts are separately rate limited.
- Redis is required in production for shared rate limits across application instances. The application fails closed for protected actions when production Redis is unavailable.
- Receipt objects use private S3 compatible storage and short lived upload URLs. Receipt viewing links are short lived and permission checked.
- Paystack webhooks are authenticated using HMAC SHA512 and timing safe signature comparison. Stored payment amount and currency must match the provider event before ledger posting.
- Withdrawal approvals require distinct authorised officers. The initiator cannot approve their own request under the default policy. Approval policy versions are retained with each request.

## Financial execution boundary

The current build records and approves withdrawal requests but does not execute payouts. A future payout adapter must be explicitly enabled, use an idempotent provider reference, verify transfer webhooks and post a balanced ledger transaction only after provider confirmation. No withdrawal should be sent merely because a user interface displays 100 percent approval.


## Payment receipts, announcements and event media

Payment receipts, announcement attachments and event media are stored in private S3-compatible storage. Upload URLs are short lived, size-limited, scoped to the authenticated uploader and point to untrusted staging prefixes. Before an object is attached to a payment, announcement or event, the server verifies ownership, stored content type, stored length and file signature, then scans the bytes with ClamAV. Only clean files are promoted into approved private prefixes. Infected and signature-invalid files are moved to private quarantine, recorded in the audit log and never exposed through application download routes. Scanner outages and timeouts fail closed. Public/member pages receive expiring signed download URLs only after audience and permission checks pass.

ClamAV is reached only over a trusted private network. Its TCP protocol has no authentication or encryption; do not publish port 3310 to the public internet. The Docker Compose host mapping is loopback-only for local development. The scanner container uses the official image health check and requires substantial memory; plan approximately 4 GiB for the scanner service.

The daily cleanup workflow runs at 03:17 UTC and can be manually triggered. It removes staging objects older than 24 hours, approved objects not referenced by payment, announcement or event records after a 24-hour grace period, and quarantine objects older than 30 days. It skips until the required database and S3 repository secrets are configured. Verify storage-provider support for copy, list, delete and tagging operations before production. Configure bucket CORS for exact application origins; do not make the bucket public.