# Product specification

## Purpose

AJSOSA is the digital operating environment for the alumni association. It supports the member lifecycle and preserves institutional records across changes in leadership.

## Audiences

Public visitors, members, graduating set coordinators, executive officers, finance officers, election officers and independent credential verifiers.

## Delivered product areas

- **Public website:** association story, history, news and public credential verification.
- **Member portal:** personal membership record, printable membership and attendance certificates, payment obligations, attendance history and code check in, graduating set activity, announcements, election participation, an in app notification inbox and an opt in directory with separate email and phone consent.
- **Administration:** permission tailored officer workspaces for association leadership, secretaries, treasurers and graduating set officers; member application review, configurable registration form fields, graduating set management, executive appointments, scoped permissions, meetings, attendance sessions, financial verification, withdrawal approvals, exports, announcements, elections, credential revocation and audit history.
- **Participation:** association wide and graduating set meetings, temporary attendance codes, dynamic QR, server time enforcement, duplicate prevention and signed attendance evidence.
- **Credentials:** membership and attendance credentials have unique identifiers, signed payloads, issuer information, public verification and revocation status.
- **Finance:** registration obligations, dues, manual bank transfer evidence, Paystack initialisation and webhook settlement, provider reconciliation, balanced ledger entries, approval policies and withdrawal requests. Bank payout execution is not enabled.
- **Governance and elections:** configurable positions, appointments, permission scopes, association wide publishing for authorised President and Secretary appointments, graduating set publishing for appointed set secretaries, candidate nominations, eligibility checks, online voting, supervised physical ballot intake and aggregated results.

## Product areas still to deliver

- Public event calendar and event registration.
- Committee records, committee membership, committee scoped meetings and committee administration.
- Event attendance eligibility and event participant records.
- Welfare cases, mentorship, volunteering, alumni projects and opportunity listings.
- Additional registration workflow stages, conditional field logic, file upload questions and approval workflows beyond the current configurable field set.
- Document archive, downloadable association records and server generated bulk PDF packages.
- Outbound email notification delivery, scheduled meeting reminders and notification preferences. The current notification centre is in app only.
- Governance terms, endorsements, nomination appeals, election disputes, independent observer workflows and formal handover records.
- Additional financial categories and scheduled recurring contribution generation.

## Core product rules

- Membership identity is permanent and independent of current financial standing.
- A membership ID is issued only after configured registration payment and approvals succeed.
- Graduation year is validated and cannot be silently changed after ID issuance.
- The server generates identifiers and enforces uniqueness with database constraints.
- Set attendance and association attendance remain distinct measures.
- Attendance sessions expire according to server time.
- A member can check in only once for a defined attendance opportunity.
- Manual corrections preserve the original event and record actor, reason and approval.
- Attendance evidence is not automatically election eligibility.
- Election policies include membership status, attendance and dues rules; the eligibility decision is rechecked when a ballot is submitted.
- Online and physical ballots share the same one ballot per member constraint. Participation and ballot records have no direct foreign key, but this is not cryptographic unlinkability against privileged database operators.
- Payment screenshots are evidence for manual review, not proof of settlement.
- Financial execution requires completed approval policy, provider confirmation and ledger recording. The current system does not execute bank payouts.
- Administrative authority is granted through scoped permissions, not merely by displaying a title.
- Directory access is for authenticated active members. A member must opt in to directory visibility and separately consent to email and phone sharing.
- Sensitive operations produce audit events.

## Release boundary

The platform must not be treated as production ready solely because it builds. Production activation requires live SMTP, private object storage and Paystack staging validation, browser end to end tests, election privacy review, backups and restore drills, monitoring, incident procedures and authorised AJSOSA acceptance.
