# Product specification

## Purpose

AJSOSA is the digital operating environment for the alumni association. It supports the full member lifecycle and preserves institutional records across changes in leadership.

## Audiences

1. Public visitors researching the association.
2. Members managing their identity, participation and obligations.
3. Set coordinators managing graduating set communities.
4. Executive officers managing association operations.
5. Finance officers managing receipts, dues, ledger activity and approved payouts.
6. Election officers managing candidacy and voting.
7. Independent verifiers checking issued credentials.

## Product areas

### Public website
Association story, history, leadership, news, events, membership information, contact and public credential verification.

### Member portal
Profile, membership card, certificate, payments, obligations, attendance history, meeting credentials, set community, announcements, events, welfare and directory privacy.

### Administration
Member review, configurable registration forms, set management, executive appointments, permission policies, meetings, attendance sessions, financial verification, approvals, exports, announcements, documents and audit logs.

### Participation
Association wide, set, committee and event attendance. Organisers configure eligibility, check in windows, evidence templates and attendance policy. Check ins are authenticated and validated by the server. A credential is issued only after a successful attendance record is committed.

### Credentials
Membership and attendance credentials have unique identifiers, issuer information, signed payloads, issue history and revocation status. Public verification reveals only approved fields. A QR code is a pointer to a verification service, not proof by itself.

### Finance
Flexible registration charges, annual dues, monthly dues, levies, donations and event contributions. Payments are linked to obligations and periods. Manual receipt review and provider webhook reconciliation are separate payment paths. Withdrawals use configurable approval policies and a ledger.

### Governance and elections
Positions, assignments, permissions, committees, administration terms, configurable eligibility rules, candidate applications, endorsements, voter eligibility, secret ballots, results, disputes and handover records.

## Core product rules

- Membership identity is permanent and independent of current financial standing.
- A membership ID is issued only after the configured registration payment and approvals succeed.
- Graduation year is validated against the member profile and cannot be silently changed after ID issuance.
- The server generates identifiers and enforces uniqueness with database constraints.
- Set attendance and association attendance remain distinct measures.
- A meeting can contribute to more than one reporting scope without duplicate counting in the same metric.
- Attendance sessions expire according to server time.
- A member can check in only once for a defined attendance opportunity.
- Manual corrections preserve the original event and record the actor, reason and approval.
- Attendance evidence is not automatically election eligibility.
- Election policies are versioned and assessments retain the policy version used.
- Payment screenshots are evidence for manual review, not proof of settlement.
- Financial execution requires completed approval policy, provider confirmation and ledger recording.
- Administrative authority is granted through scoped permissions, not merely by displaying a title.
- Directory visibility is available to authenticated members but each field has a member controlled privacy rule and an association level minimum.
- Sensitive operations produce immutable audit events.

## Initial delivery boundaries

The first delivery establishes the public website, visual language, responsive layout and route structure. Authentication and transactional modules must not be represented as production ready until the backend, database, authorization, tests and provider integrations have been implemented.
