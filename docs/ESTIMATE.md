# Indicative Build Estimate

## Leadership Training School, Eastern Naval Command

**Purpose:** Planning estimate for the Commanding Officer  
**Status:** Preliminary; refine after requirements, hosting, and procurement decisions  
**Estimate basis:** Existing ENC LMS codebase and the MVP scope in [PLAN.md](./PLAN.md)

## 1. Executive estimate

The repository already contains a working foundation: a web application, API, authentication and role controls, user administration, terms and courses, database migrations, local development services, and continuous integration. It is not yet a complete learning management system or ready for operational use.

| Measure | Indicative estimate |
|---|---:|
| Time to a controlled pilot | **16–22 calendar weeks** after the required staff and decisions are available |
| Total delivery effort | **Approximately 85–115 person-weeks** |
| Core delivery team | **4 software engineers** (2 frontend and 2 backend), with product, UX, QA, and infrastructure/security support |
| Monetary budget | **To be priced by the Command's HR, ICT, and procurement teams** using the resource and procurement list below |

A person-week is one person working full time for one week. Calendar duration assumes work can run in parallel and school representatives and ICT contacts are available for timely decisions. The estimate is for a bounded pilot, not full commercial-LMS feature parity.

## 2. What is already in place

- React and TypeScript web application, NestJS API, and background worker.
- PostgreSQL data model and migration setup; Redis-backed sessions and job queue.
- OIDC sign-in capability, user roles, administrator user management, and authorization guards.
- Academic terms and course administration, including role-aware course visibility.
- Shared API contracts, local Docker-based development dependencies, and CI checks.
- Initial product scope, architecture, and security considerations.

The existing work reduces startup effort, but production hosting, school-specific validation, remaining learning features, operational controls, and user acceptance testing are still required.

## 3. Proposed pilot scope

### Included in the estimate

1. **User access and administration**
   - Approved institutional SSO, role mapping, user provisioning, and administrator controls.
   - Roles for administrators, instructors, and students.
2. **Academic organisation**
   - Terms, courses, sections, enrolment, and administrator CSV import.
3. **Learning materials**
   - Course modules and lessons, rich-text authoring, file upload, draft/publish workflow, and content ordering.
4. **Assessment**
   - Assignments, due dates, text and file submissions, grading, feedback, and a points-based gradebook with CSV export.
5. **Communication**
   - Course announcements and email/in-app notifications for agreed key events.
6. **Administration and records**
   - Role-aware dashboards, audit records for sensitive administrative and grade changes, and agreed operational reports.
7. **Production readiness**
   - Approved deployment, backups and restore test, monitoring, accessibility checks, security review, performance checks, documentation, and pilot training.

### School requirements to confirm before treating these as committed scope

The current product plan does **not** explicitly include attendance, certificates, course-completion rules, training-history transcripts, or command-specific reporting. These may be important to the School. Confirm whether each is required for the first pilot; adding them may affect schedule and effort.

## 4. Work breakdown and schedule

The workstreams below overlap where practical. The final pilot date depends on the selected hosting environment, SSO access, and school acceptance testing.

| Workstream | Indicative effort | Indicative elapsed time | Main outputs |
|---|---:|---:|---|
| Requirements, workflow mapping, and UX | 5–7 person-weeks | 1–2 weeks | Approved pilot requirements, user journeys, acceptance criteria, and prioritised backlog |
| Platform, SSO, and deployment foundation | 8–11 person-weeks | 2–3 weeks | Production/staging setup, identity-provider integration, configuration and secrets handling |
| Sections, enrolment, and academic administration | 12–16 person-weeks | 3–4 weeks | Section management, enrolment, imports, and school-ready course administration |
| Course content and file handling | 10–13 person-weeks | 2–3 weeks | Modules, lessons, publishing, uploads/downloads, and file safety controls |
| Assignments, submissions, and gradebook | 14–18 person-weeks | 4–5 weeks | Assignment workflow, student submissions, instructor grading, feedback, gradebook and export |
| Announcements, notifications, audit, and reports | 8–11 person-weeks | 2–3 weeks | Agreed communications, sensitive-action audit trail, and pilot reports |
| Integration, QA, accessibility, security, and performance | 12–16 person-weeks | 3–4 weeks | Test evidence, defect correction, security/accessibility review, restore and load-test results |
| Data preparation, training, and pilot rollout | 6–9 person-weeks | 2–3 weeks | Approved initial data, user guides, training, pilot support and handover |
| Project/product coordination and governance | 10–14 person-weeks | Throughout | Decisions, planning, risk management, school reviews, and delivery reporting |
| **Total planning range** | **Approximately 85–115 person-weeks** | **16–22 weeks** | **Controlled pilot and handover** |

These are planning ranges, not contractual delivery dates. Attendance, certificates, migration from another system, SAML integration if OIDC is unavailable, or major changes in requirements should be estimated separately after discovery.

## 5. People and time required

| Role | Indicative involvement | Responsibility |
|---|---:|---|
| School product owner / training representative | 0.5–1.0 FTE during delivery | Makes scope decisions; validates course, assessment, reporting, and acceptance workflows |
| Project coordinator / delivery lead | 0.5 FTE | Schedule, risks, decisions, dependencies, and progress reporting |
| Technical lead / backend engineer | 1.0 FTE | Architecture, API, data model, security controls, integration, and code review |
| Backend engineer | 1.0 FTE | API features, database, background jobs, imports, notifications, and reporting |
| Frontend engineers | 1–2 FTE | Student, instructor, and administrator interfaces |
| QA / test engineer | 1.0 FTE, increasing from foundation phase | Test planning, automation, acceptance support, regression, and release evidence |
| UX / accessibility designer | 0.3–0.5 FTE during early design and review | Workflow prototypes, usability, responsive design, and accessibility |
| ICT / infrastructure and security support | 0.5 FTE during setup and hardening; on-call for decisions | Hosting, identity provider, network, backups, monitoring, security approval, and deployment |
| School subject-matter representatives | 3–5 hours per week during requirements and acceptance | Validate curriculum, course setup, grading, attendance/completion needs, and pilot content |
| Records / data representative | As required during data preparation | Approves data sources, formats, retention, and migration checks |

The core engineering assumption is four engineers. Reducing the team may reduce parallel delivery and extend the calendar schedule. Availability of the School's product owner and ICT/identity contacts is a critical dependency.

## 6. Infrastructure and procurement to assess

The project should use the hosting environment approved by the Command's responsible ICT and information-security authorities. Do not assume that public cloud hosting is permitted until this is confirmed.

### Minimum environments and services

- **Development:** Local developer machines and the existing Docker-based PostgreSQL, Redis, object-storage, and email test services.
- **Staging/test:** A separate environment for acceptance testing, migration rehearsals, and release checks.
- **Production:** Web application, API, and background worker; PostgreSQL; Redis; and S3-compatible file storage.
- **Backups and recovery:** Encrypted database and file backups, retention policy, restore procedures, and a witnessed restore test.
- **Network and access:** Approved DNS, TLS certificates, firewall/routing rules, administrative access controls, and any required private connectivity.
- **Monitoring and support:** Application and infrastructure logs, error reporting, uptime/health monitoring, alert routing, and an incident contact.
- **Email:** Approved transactional email/SMTP service for account and course notifications.
- **File safety:** File-size/type limits and malware scanning before files are made available to other users.
- **Security services:** Approved secrets storage, vulnerability/dependency scanning, patching process, and security review.

### Procurement/cost lines for ICT and Finance to price

| Cost line | What to obtain |
|---|---|
| Staff or delivery contract | Cost by role and estimated person-weeks; include delivery coordination and handover |
| Hosting or data-centre capacity | Separate staging and production compute, database, Redis, storage, network, backup, and support charges |
| Storage and data transfer | Initial file allowance, expected growth, backup copies, and transfer/egress charges |
| Domain, certificates, and email | Whether existing Command services can be used or new service charges apply |
| Security and assurance | Internal review or independent penetration test, remediation allowance, and any required certification |
| Migration and data preparation | Source-system export, data cleansing, mapping, reconciliation, and any contractor/vendor charges |
| Training and support | Training sessions, user materials, pilot support, and post-launch service coverage |
| Contingency | Set by the Command after scope and hosting quotations; do not treat it as available feature scope |

The application stack is based largely on open-source components, so no commercial software licence is assumed for the core application. Hosting, email, security assurance, support, and any identity-provider or third-party service charges are not included in that statement and must be confirmed.

**Monetary total is not responsibly estimable from the repository alone.** Finance/Procurement should apply approved local rates to the role effort above and obtain quotations for the hosting and service lines. Record one-time implementation costs separately from recurring annual operating costs.

## 7. Operating costs and ownership after launch

The School/Command will need named owners for:

- Application support, user access, course setup, and issue escalation.
- Infrastructure, database and file-storage monitoring, backup verification, patching, and recovery.
- Identity-provider and email integration changes.
- User onboarding/offboarding, data retention, audit-log review, and access review.
- Release approval, incident response, and vendor/hosting coordination.

Set the support rota and annual operating budget before the pilot begins. A pilot is not complete until responsibility for these activities is formally assigned.

## 8. Assumptions and exclusions

### Assumptions

- The first release is for one School/Command and a defined pilot cohort; multi-tenancy is not required.
- OIDC is available and the identity-provider team can provide a test configuration. If only SAML is supported, re-estimate the integration.
- The School provides course structures, representative content, grading rules, and named acceptance testers.
- The Command provides an approved hosting decision and access to required ICT/security personnel.
- The MVP uses a points-based gradebook; weighted categories and complex rubrics are deferred.
- Existing user/course data can be exported in a usable format if migration is required.

### Not included unless separately approved

- Quizzes/exam engine, discussions, calendar, peer review, weighted grading, advanced analytics, or AI features.
- Attendance tracking, certificates, completion transcripts, or custom command reporting; these require confirmation and separate sizing.
- SIS integration, LTI, SCORM, Common Cartridge, video-conferencing integration, native mobile applications, or offline operation.
- Large-scale historical data cleansing or migration from a legacy system.
- Hardware purchase, hosting/service charges, formal certification fees, and ongoing operational staffing costs.

## 9. Main risks and controls

| Risk | Control / decision needed |
|---|---|
| Hosting or data classification constraints are discovered late | Obtain written hosting and information-handling approval before production architecture is fixed |
| SSO integration is delayed or unsupported | Engage the identity-provider team in the first two weeks; confirm OIDC/SAML and role mapping |
| School workflows differ from the current LMS assumptions | Name a product owner and validate sample course, assessment, grading, attendance, and reporting workflows early |
| Migration data is incomplete or inconsistent | Obtain sample exports early and run a rehearsal with reconciliation before pilot |
| Additional features expand the MVP | Approve a fixed pilot scope; size additions separately and document schedule impact |
| File storage, backups, or email are under-provisioned | Forecast cohort size, file size, retention, and notification volumes before procurement |
| Limited QA and security time increases launch risk | Protect dedicated test/security capacity and make quality gates mandatory for pilot approval |
| No post-launch owner is assigned | Name application and infrastructure owners and agree support/incident procedures before handover |

## 10. Decisions requested from the Commanding Officer

1. Approve a **16–22-week planning window** for a controlled pilot, subject to discovery and resourcing.
2. Appoint a School product owner and academic representatives for requirements and acceptance.
3. Direct ICT/security to decide the approved hosting model and information-handling requirements.
4. Direct the identity-provider team to confirm OIDC or SAML support, test access, and required user/role attributes.
5. Confirm whether attendance, completion certificates/transcripts, and command-specific reports are essential for the first pilot.
6. Confirm pilot cohort size, expected concurrent users, course count, file/video requirements, and retention needs.
7. Ask Finance/Procurement to price the staffing and procurement lines in Section 6 and separate one-time from annual costs.
8. Confirm whether data must be migrated from any existing training or records system.

**Recommended next step:** Run a short discovery and approval phase to close these decisions, validate pilot workflows, and return a priced baseline schedule and budget for approval before committing to a production launch date.
