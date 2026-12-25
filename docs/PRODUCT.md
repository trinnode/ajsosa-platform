# Product specification

## Purpose
AJSOSA is the digital operating environment for the alumni association. It supports the full member lifecycle and preserves institutional records across changes in leadership.

## Audiences
Public visitors, members, set coordinators, executive officers, finance officers, election officers and independent credential verifiers.

## Product areas
- **Public website:** association story, history, leadership, news, events, membership information and public credential verification.
- **Member portal:** profile, membership card, certificate, payments, obligations, attendance history, meeting credentials, set community, announcements, events, welfare and directory privacy.
- **Administration:** member review, configurable registration forms, set management, executive appointments, permission policies, meetings, attendance sessions, financial verification, approvals, exports, announcements, documents and audit logs.
- **Participation:** association wide, set, committee and event attendance. Organisers configure eligibility, check in windows, evidence templates and attendance policy.
- **Credentials:** membership and attendance credentials have unique identifiers, issuer information, signed payloads, issue history and revocation status.
- **Finance:** flexible registration charges, annual dues, monthly dues, levies, donations and event contributions. Payments are linked to obligations and periods.
- **Governance and elections:** positions, assignments, permissions, committees, administration terms, configurable eligibility rules, candidate applications, endorsements, voter eligibility, secret ballots, results, disputes and handover records.

## Core product rules
- Membership identity is permanent and independent of current financial standing.
- A membership ID is issued only after configured registration payment and approvals succeed.
- Graduation year is validated and cannot be silently changed after ID issuance.
- The server generates identifiers and enforces uniqueness with database constraints.
- Set attendance and association attendance remain distinct measures.
- A meeting can contribute to multiple reporting scopes without duplicate counting in the same metric.
- Attendance sessions expire according to server time.
- A member can check in only once for a defined attendance opportunity.
- Manual corrections preserve the original event and record actor, reason and approval.
- Attendance evidence is not automatically election eligibility.
- Election policies are versioned and assessments retain the policy version used.
- Payment screenshots are evidence for manual review, not proof of settlement.
- Financial execution requires completed approval policy, provider confirmation and ledger recording.
- Administrative authority is granted through scoped permissions, not merely by displaying a title.
- Directory access is for authenticated members, with member privacy settings for each field.
- Sensitive operations produce immutable audit events.

## Initial delivery boundary
The first delivery establishes the public website, visual language, responsive layout and route structure. Authentication and transactional modules are not production ready until backend, database, authorization, tests and provider integrations are implemented.
