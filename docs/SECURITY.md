# Security and privacy baseline

## Identity and access
Use maintained authentication with secure, HTTP only, same site cookies. Authorization is server side and deny by default. Resolve permissions from active assignments and scoped grants. Never trust a role name supplied by the browser.

## Member privacy
Directory access is authenticated. Phone, email, location, employment and profile visibility are separate privacy fields. Public verification exposes only an explicit allowlist. Never expose receipt images or personal documents through public storage URLs.

## Attendance
Attendance codes are random, high entropy, hashed at rest, bound to one meeting and one session, and checked against server time. Apply rate limits and enforce uniqueness in PostgreSQL. Record verification method and retain an audit trail for corrections.

## Credentials
Use a maintained Ed25519 implementation. Keep private signing keys outside the database and source control. Publish public keys with key identifiers. Support rotation, revocation and historical verification. A QR code is not a security control by itself.

## Payments and withdrawals
Verify provider webhook signatures and idempotency. A screenshot is not settlement evidence. Separate payment submission from verification. Use a double entry ledger. Require the configured approval threshold before payout execution.

## Files and exports
Validate file type and size, scan uploads where available, store private objects outside the web root and serve them through short lived authorised links. Generate exports after permission checks and record export actor, filters and time.

## Operations
Use TLS, secure headers, dependency updates, rate limits, encrypted backups and tested restore procedures. Keep production secrets out of GitHub.

## Credential key setup

Generate an Ed25519 key pair outside the repository and keep the private key in a secret manager:

```sh
openssl genpkey -algorithm ED25519 -out ajsosa-credential-private.pem
openssl pkey -in ajsosa-credential-private.pem -outform DER | base64 -w0
openssl pkey -in ajsosa-credential-private.pem -pubout -outform DER | base64 -w0
```

Set the first encoded value as `CREDENTIAL_PRIVATE_KEY_BASE64`, the second as `CREDENTIAL_PUBLIC_KEY_BASE64`, and set a unique `CREDENTIAL_SIGNING_KEY_ID`. Retain old public keys in `CREDENTIAL_PUBLIC_KEYS_JSON` during rotation so previously issued credentials remain verifiable. Never commit the PEM files or encoded private key.

## First administrator

Create and verify the intended officer account first. Set `INITIAL_ADMIN_EMAIL` temporarily, run `npm run db:seed`, confirm the officer can access the administration workspace, then remove the bootstrap email from the runtime environment. The bootstrap script is not a recurring role management mechanism.

## Attendance and payment abuse controls

- Attendance codes are generated server side, hashed before storage and checked against the session expiry using server time.
- Check in attempts are limited to ten per member and meeting within five minutes. Attendance session generation is limited to five per officer per hour.
- Receipt upload URL creation is limited to ten requests per member per hour. Manual and online payment starts are separately rate limited.
- Redis is required in production for shared rate limits across application instances. The application fails closed for protected actions when production Redis is unavailable.
- Receipt objects use private S3 compatible storage and five minute upload URLs. Receipt viewing links are short lived and permission checked.
- Paystack webhooks are authenticated using HMAC SHA512 and timing safe signature comparison. Stored payment amount and currency must match the provider event before ledger posting.
- Withdrawal approvals require distinct authorised officers. The initiator cannot approve their own request under the default policy. Approval policy versions are retained with each request.

## Financial execution boundary

The current build records and approves withdrawal requests but does not execute payouts. A future payout adapter must be explicitly enabled, use an idempotent provider reference, verify transfer webhooks and post a balanced ledger transaction only after provider confirmation. No withdrawal should be sent merely because a user interface displays 100 percent approval.
