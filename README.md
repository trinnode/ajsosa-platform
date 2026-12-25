# AJSOSA Digital Alumni Platform

A secure digital home for the AJSOSA community. The platform brings membership identity, verifiable credentials, association governance, meetings, attendance, finance, elections and alumni engagement into one coherent system.

## Product principles

- **Institutional trust:** every important record has provenance, an owner and an audit history.
- **Member first:** the public website, member experience and administrative tools share one considered design language.
- **Verifiable by design:** membership and attendance credentials can be checked independently without exposing private member data.
- **Configurable governance:** association rules, approval thresholds, offices and election requirements are data, not hard coded assumptions.
- **Accessible and resilient:** responsive layouts, keyboard support, reduced motion and graceful behaviour on slower connections.
- **Portable deployment:** Docker first, PostgreSQL as the system of record and no mandatory hosting provider.

## Repository status

The repository is being built in deliberate stages. The first delivery establishes the public experience and the design system. Authentication, member records, credentials, attendance, finance, governance and elections will be introduced in subsequent implementation stages with tests and documentation.

## Planned architecture

| Area | Responsibility |
| --- | --- |
| Public experience | Association story, news, events, membership information and verification |
| Member portal | Profile, membership card, dues, attendance, credentials and community |
| Administration | Members, sets, meetings, attendance, finance, approvals and reports |
| Governance | Offices, permissions, committees, elections and audit trails |
| Credential service | Signed membership and attendance credentials with revocation checks |
| Reporting | Filtered reports, analytics and controlled exports |

## Design direction

The visual identity uses an editorial display voice, warm paper surfaces, aubergine and purple depth, midnight navy interaction states and restrained metallic details. Motion is intentional and progressive: it should clarify hierarchy, add depth and never block access to information.

## Development

The application workspace and exact setup instructions will be added with the initial application scaffold. See [docs/PRODUCT.md](docs/PRODUCT.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md) as they are introduced.

## Security

Never commit credentials, production secrets, payment keys, private signing keys or real member information. Use environment variables and the documented secret management approach. Production financial actions and governance decisions must be protected by server side authorization and append only audit records.

## Licence

Licence selection is pending confirmation from the association. Do not assume this repository is open source.
