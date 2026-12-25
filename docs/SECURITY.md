# Security and privacy baseline

## Identity and access
Use a maintained authentication library with secure, HTTP only, same site cookies. Require email or phone verification according to the approved onboarding policy. Sensitive actions require recent authentication where appropriate.

Authorization is server side and deny by default. Resolve permissions from active assignments and scoped grants. Never trust a role name supplied by the browser.

## Member privacy
The directory is available to authenticated members, but phone, email, location, employment and profile visibility are separate privacy fields. Public credential verification exposes only an explicit allowlist. Do not expose receipt images or personal documents through public storage URLs.

## Attendance
Attendance codes are random, high entropy, hashed at rest, bound to one meeting and one session, and checked against server time. Apply rate limits. Enforce uniqueness in PostgreSQL. Record the verification method and retain a tamper evident audit trail for corrections.

## Credentials
Use a well maintained Ed25519 implementation. Keep private signing keys outside the database and source control. Publish public keys with key identifiers. Support rotation, revocation and historical verification. A QR code is not a security control by itself.

## Payments and withdrawals
Verify provider webhook signatures and idempotency. A screenshot is not settlement evidence. Separate payment submission from payment verification. Use a double entry ledger. Require the configured approval threshold before payout execution. Never allow an initiator to satisfy a second approval unless the policy explicitly permits it.

## Files and exports
Validate file type and size, scan uploads where available, store private objects outside the web root and serve them through short lived authorised links. Generate exports on the server after permission checks. Record export actor, filters and time.

## Operations
Use TLS, secure headers, dependency updates, rate limits, encrypted backups and tested restore procedures. Keep production secrets out of GitHub. Log security events without logging passwords, authentication tokens, payment secrets or unnecessary personal data.
