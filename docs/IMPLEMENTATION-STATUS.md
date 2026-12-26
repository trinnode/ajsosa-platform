# Implementation status

This document separates implemented workflows from release requirements and product areas that are not yet complete. A passing build is not evidence of production readiness.

## Implemented

- Private repository and Next.js TypeScript application.
- Responsive public website with custom typography, scroll motion, parallax storytelling, set carousel and lazy loaded Three.js sculpture.
- Member portal and role aware officer workspaces with permission protected API routes, navigation visibility based on active appointments and scope, and separate member facing notices.
- Better Auth email and password authentication with mandatory email verification and SMTP delivery integration.
- PostgreSQL Prisma schema and committed initial migration for accounts, members, graduating sets, meetings, attendance, credentials, payments, finance, governance, announcements and elections.
- Docker multi stage build and Compose services for PostgreSQL, Redis, one shot Prisma migration and web startup.
- Readiness endpoint checks database, Redis, authentication configuration, credential signing key pair, SMTP configuration and private object storage configuration.
- Baseline browser security headers and hidden framework identification header.
- Authenticated membership applications, graduating set registration controls and application approval.
- Membership issuance only after email verification, application approval and verified registration payment.
- Ed25519 signed membership credentials, QR verification, Code 128 barcode, public credential artwork and authenticated A4 print pages that members can save as PDF.
- Public credential verification checks signature, signed claims, revocation and current membership status.
- Permission protected credential register and credential revocation with audit history.
- Member status actions for suspension, resignation, deceased records and reinstatement of suspended members, with audit history.
- Association and graduating set meetings, meeting opening, closing and cancellation.
- Attendance sessions with ten minute codes, dynamic QR, previous code revocation, meeting time enforcement, scope checks, duplicate check in protection and signed attendance credentials.
- Committee and event meeting scopes fail closed until eligibility models are implemented.
- Member payment centre, private receipt upload links, bank transfer submissions, Paystack initialisation, signed webhook settlement and officer initiated provider reconciliation for ambiguous pending charges.
- Atomic manual payment verification and rejection, duplicate receipt prevention, obligation allocation controls and balanced double entry ledger posting.
- Configurable bank destinations, association and set dues generation, finance exports and audited report downloads.
- Configurable executive positions, scoped appointments, privilege escalation protection and audited revocation.
- Versioned withdrawal approval policies, distinct signatories, approval threshold validation, automatic expiry reconciliation and audit history.
- Withdrawal approval is separate from payout execution; the current system does not transfer funds.
- Announcement drafting, publishing, archiving and audience targeting for public, members and graduating sets. Association wide publication is limited to authorised association appointments; set notices are limited to active appointments scoped to that graduating set. The editor exposes only the audiences and sets the current officer can publish to.
- Public announcement pages and a member announcement feed.
- Graduating set administration with registration activation and archive controls.
- Member portal pages for personal membership records, full attendance history and meeting code check in, graduating set activity, and the alumni directory.
- Opt in member directory with separate consent for profile, email and phone visibility. Directory results are restricted to active members and private contact details are only returned when the member explicitly enables them.
- Election setup, office configuration, nomination windows, member eligibility checks, candidate review, one ballot per eligible member, online voting, supervised physical ballot intake, separate turnout counts, result aggregation and atomic expiry closure through the private maintenance worker. Candidate recusal is rechecked inside serializable administration and physical-ballot transactions. Public result reads are read-only.
- An internal election threat-model and independent-review preparation document records the ballot privacy trust model, physical ballot custody limitations and mandatory pre-election verification matrix. Independent sign-off remains mandatory before official use.
- Voter participation records and ballot records are stored in separate tables with no direct voter-to-ballot relation.
- Unit tests for Ed25519 credential signing, approval threshold decisions and membership status transitions.
- Configurable member registration fields with type, required, options and ordering controls; applicant answers are validated server side and visible only in the member and authorised administration views.
- In app notifications for published announcements, scheduled meetings and meeting opening, membership approval, verified payments and election nomination/voting windows. Notification reads are private to the owning account and deduplicated.
- Officer dashboards with permission scoped member, attendance, finance, approval and meeting workload metrics, recent activity for authorised association administrators, and role specific quick actions.
- CI checks for zero npm dependency advisories, Prisma validation and clean PostgreSQL migrations, type checking, unit tests, lint, production build, public route and unauthenticated access control smoke tests, live database/Redis/signing readiness checks, Docker Compose validation, and web plus migration image builds.
- Architecture, security, design, operations and implementation documentation.

## Release boundaries and remaining work

- **Election privacy assurance:** current ballot storage separates participation from ballot records, but it is not cryptographic unlinkability against a privileged database operator. Independent election security review, threat modelling, secret ballot acceptance tests, observer procedures and a tamper evident election audit are still required before official elections.
- **Live provider validation:** configure a real Paystack account, deploy the webhook endpoint, verify provider reconciliation and complete staging payment tests.
- **Payout execution:** no bank payout is performed after withdrawal approval. Provider transfer initiation, idempotency, webhook settlement, ledger posting and failure reconciliation remain disabled.
- **Credential operations:** generate production Ed25519 keys in a secret manager, rehearse rotation and recovery, and test revocation and key retention independently.
- **Receipt storage and malware operations:** ClamAV scanning, MIME/signature validation, private staging, quarantine and fail-closed upload handling are implemented. Still run real S3 upload/download, CORS, least-privilege access-isolation, bucket-versioning and restore tests in staging.
- **Email operations:** transactional email outbox persistence, verified-address and explicit member opt-in targeting (default off), atomic worker claims, bounded exponential retries and dead-letter handling are implemented for in-app notifications. Still configure production SMTP, verify inbox delivery, connect provider-specific delivery/bounce webhooks and monitor unsubscribe/bounce suppression.
- **Membership documents:** server generated PDF files, bulk printing and downloadable archive packages. Members can currently print the authenticated A4 certificate page to PDF from their browser.

- **Committee management:** committee records, committee membership and scoped meeting eligibility remain unimplemented. Association and graduating-set event publishing, registration and officer operations are implemented.
- **Governance:** election rules and policy editor, nomination appeal flow, independent observer workflow and formal results certification.
- **Additional association services:** welfare cases, mentorship, volunteering, projects and alumni opportunities.
- **Reporting:** PDF layouts, field selection, large asynchronous exports and scheduled reports.
- **Testing:** CI now includes Playwright browser acceptance for public home/news/events/login, keyboard focus, mobile/desktop overflow and unauthenticated portal redirects. Authenticated officer/member, payment, attendance, credential, election and governance journeys still require synthetic-account staging tests, plus accessibility, mobile performance and penetration testing.
- **Operations:** structured request-error logging and separate liveness/readiness probes are implemented. Still configure central log retention/alerts, production hosting, domain and TLS, database and object-storage backups, tested restore, incident drills and rollback.
- **Privacy and legal:** retention schedule, consent and privacy notices, data export and deletion processes, and Nigeria Data Protection Act compliance review.

## Release rule

The platform must not be described as 9/10 production ready until all critical release checks have passed in a staging environment with synthetic records and authorised association officers. No placeholder values, unconfigured integrations or untested governance decisions may be represented as live association records.

- Announcement and event media publishing: officers can upload up to eight JPG, PNG, WebP or PDF attachments (10 MB each) through short-lived presigned uploads. Objects remain in private storage, ownership and stored size/type are checked before publication, and public or member pages receive short-lived download URLs. Configure bucket CORS for the exact application origin and PUT with Content-Type.
- Association events: association-wide public/member events and graduating-set events have separate audience scopes, schedules, venue information, registration windows, optional capacity, media and publication states. President and Secretary association appointments can manage general events; active set appointments with meeting-management permission can manage only their assigned sets.
- Event discovery and registration: public events appear on /events and have shareable detail pages; member-only and set-only events are filtered in the member portal. Registration requires an active membership, enforces event audience and registration windows, prevents duplicate registrations, uses serializable transactions for capacity and waitlist decisions, and promotes the next waitlisted member when a confirmed place is cancelled.
- Event publication creates in-app notifications for the matching active member audience. Event registrations and cancellations are recorded against the member and event.


- Event operations for authorised officers: edit published or scheduled events with optimistic concurrency, cancel events with notifications to registrants, inspect registration counts and view a privacy-conscious attendee register. Set-scoped officers are restricted to events within their assigned graduating sets. Officers can also cancel an individual confirmed or waitlisted registration; confirmed cancellations atomically promote the next waitlisted member, notify both affected members and create an audit record.
- Event attendee export: authorised officers can download a complete CSV of event registrations. Exports include only attendee name, membership number, graduating year, registration status and registration time; every export is permission checked, audit logged and protected against spreadsheet formula injection.
- Payment receipt, announcement and event media upload pipeline: private staging prefixes, MIME and file-signature checks, ClamAV scanning, fail-closed scanner outages, quarantine of infected/invalid files and promotion of clean files into approved private prefixes.
- Readiness endpoint actively pings ClamAV in addition to checking database, Redis and critical configuration.
- Daily content storage cleanup command removes stale staging objects, unreferenced approved content after a grace period and aged quarantine objects.
- Granular member and finance dashboard controls hide approval, payment verification, dues and bank destination management actions unless the active appointment grants the relevant permission.
