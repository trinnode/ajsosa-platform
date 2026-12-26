# Election security review preparation

**Status:** internal pre-review, not an independent certification. Do not use this document as approval to run an official election.

## Scope reviewed

The review covered the current election API and data model:

- Online ballot submission: `src/app/api/elections/[electionId]/ballot/route.ts`
- Supervised physical ballot entry: `src/app/api/admin/elections/[electionId]/physical-ballot/route.ts`
- Election creation and lifecycle: `src/app/api/admin/elections/route.ts` and `src/app/api/admin/elections/[electionId]/status/route.ts`
- Candidate decisions: `src/app/api/admin/elections/candidates/[candidateId]/decision/route.ts`
- Eligibility rules: `src/server/elections/eligibility.ts`
- Expiry closure: `src/server/elections/close-expired.ts`
- Result publication: `src/app/api/elections/[electionId]/results/route.ts`
- Prisma election, participation, ballot and vote models.

## Current controls observed

1. Ballot submission requires an authenticated account and an active member profile with an issued membership number.
2. Set elections check the member's graduating set. Optional attendance and verified-dues requirements are evaluated server-side.
3. Online and physical ballot paths check election state and configured time bounds inside their database transactions.
4. A unique `ElectionParticipation(electionId, memberId)` constraint prevents a member from participating twice in the same election. Ballot writes use serializable transactions and translate duplicate/serialization conflicts into a conflict response.
5. Ballot selections must cover every office exactly once; candidate IDs must refer to approved candidates in the selected office.
6. Physical ballot intake requires scoped `elections.manage` permission, prevents an officer from recording their own ballot, and applies an officer rate limit. Candidate recusal is rechecked inside serializable transactions for status changes, nomination decisions and physical ballot intake.
7. Election lifecycle windows are checked inside the serializable status transaction: nominations cannot open outside their configured window, voting cannot open before its configured start or after its end, and an election cannot be closed early to expose results. Early termination must use cancellation.
8. Participation records are stored separately from ballot and vote records. Online ballot audit entries intentionally omit the voter actor ID.
9. Expiry closure and its audit entry are now committed together. The public results GET no longer performs a state-changing closure operation; the private maintenance worker and authorised election management view perform closure.
10. Results are withheld until the election is closed.

## Material limitations and risks

| Priority | Risk | Current position | Required release control |
|---|---|---|---|
| Critical | No independent election assurance | This is an internal code review only. | Independent reviewer must inspect code, schema, deployment, access controls and operational procedures before any official election. |
| High | Ballot choices are plaintext in the database | Voter participation is separated from ballot rows, but vote choices are not end-to-end encrypted. A privileged database operator can read ballots. | Decide whether the association accepts this trust model. If not, design and independently review a cryptographic ballot protocol before use. |
| High | Physical ballot custody | An authorised officer records a supervised paper ballot using the member's membership number. The software does not prove that the paper ballot was physically cast by that member or require two independent witnesses. | Adopt a written paper-ballot custody process, two-person verification, sealed-box chain of custody, serialised paper records and reconciliation of physical papers against digital intake. |
| High | No end-to-end verifiable receipt protocol | The returned receipt is an application ballot identifier, not a cryptographic proof that a vote was included or counted correctly. | Do not describe the system as independently verifiable. If required, commission a verifiable voting design and public audit process. |
| High | Database-level anonymity is limited | Participation and ballot records are separate, but privileged operators may correlate operational timing or logs. | Restrict production database access, separate duties, retain access logs, and have the independent reviewer test correlation paths. |
| Medium | Result reconciliation | Results aggregate recorded votes and turnout. The application does not provide a signed, independently witnessed tally export or a full physical-paper reconciliation workflow. | Require a two-person signed tally review, compare participation and ballot totals, document discrepancies, and retain a signed export. |
| Medium | Audit log trust | Election audit entries are stored in the application database. They are not a tamper-evident external log or WORM archive. | Forward restricted audit events to an independently controlled append-only store and periodically export signed snapshots. |
| Medium | Voter-roll freeze and challenge process | Eligibility is checked against current membership, attendance and dues records at ballot time. | Define a published voter-roll freeze date, challenge/appeal process, corrections deadline and signed final eligible-voter count. |
| Medium | Availability and recovery | Voting depends on the application, PostgreSQL and Redis rate limiting. | Rehearse outage, database restore, rate-limit failure, incident escalation, election pause and resumption before voting. |

## Mandatory pre-election test matrix

- Two concurrent online ballot submissions by one member result in exactly one participation row and one ballot.
- Two concurrent physical ballot submissions for one member result in exactly one participation row and one ballot.
- Online and physical submissions for the same member cannot both succeed.
- A member from another graduating set cannot vote in a set election.
- Pending, suspended and resigned members cannot vote.
- Attendance and dues requirements are evaluated against verified records and the configured cutoff.
- A candidate cannot administer, approve nominations or record physical ballots in an election in which they are standing, including concurrent nomination/status changes.
- An unapproved candidate, candidate from another office, duplicate office selection or incomplete ballot is rejected.
- Voting outside the configured time window or after closure is rejected.
- Only the intended election managers can create, open, close or cancel elections in their assigned scope.
- Results are not returned while an election is open, and public result reads do not mutate election state.
- Expiry closure produces one state transition and one corresponding audit event even when multiple workers or administrators run it concurrently.
- Participation count, ballot count, per-office vote count and physical ballot register reconcile exactly.
- Audit exports contain no voter-to-ballot mapping and do not expose member details in public result responses.
- Redis, database, backup/restore and logging failures are rehearsed without silently accepting ballots.

## Required independent sign-off

Before an official election, an independent reviewer should receive:

- The exact commit SHA and production image digest.
- A schema and migration review, including uniqueness and transaction isolation.
- A scoped access-control matrix and evidence for every election management role.
- The test matrix above with reproducible automated results.
- A deployment and secret-access review, including database and audit-log operators.
- The physical ballot operating procedure and paper-to-digital reconciliation plan.
- Incident, pause, restart, recount and dispute procedures.
- A written decision by the association on the plaintext-at-rest ballot trust model and voter privacy notice.

The review must be performed against the release candidate and its actual production configuration. Any code or configuration change after sign-off requires an impact assessment and, where material, renewed review.
