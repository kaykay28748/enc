# Custom LMS Plan

## Confirmed stack

- **Frontend:** React + TypeScript + Vite
- **Backend:** Node.js + NestJS + Fastify, written in TypeScript
- **Database:** PostgreSQL
- **Architecture:** Modular monolith with a separate background worker. No microservices or Kubernetes for the MVP.
- **Auth:** Institution SSO at launch, with local development login only.

### Tooling note

This repository uses **npm workspaces** and **Biome**. The original plan proposed pnpm, but pnpm is not available in the current environment. Biome replaces ESLint/Prettier to keep the initial toolchain small. Both choices can be revisited without changing the application architecture.

## 1. MVP scope

### Build now

- SSO login, user provisioning, roles: admin, instructor, student
- Terms, courses, sections, enrollment
- Course content: modules, lessons, rich text, files, draft/publish, ordering
- Assignments: create, due dates, text/file submissions, grading, feedback
- Gradebook: points-based items, manual grades, assignment grade sync, CSV export
- Announcements
- Dashboards for students and instructors
- Admin: users, courses, enrollment, CSV import, audit log
- Email and in-app notifications for key events

### Defer

- Discussions, calendar, groups, peer review, rubrics, weighted grades
- LTI, SCORM, Common Cartridge, SIS API sync
- Video conferencing, mobile apps, analytics, AI features
- Multi-tenancy

## 2. Architecture

```text
React SPA (Vite) ──HTTPS──> NestJS API (Fastify)
                                  │
                    ┌─────────────┼─────────────┐
                    ▼             ▼             ▼
               PostgreSQL       Redis         S3 storage
                                  │
                                  ▼
                            BullMQ worker
```

- **API:** REST, versioned under `/api/v1`, OpenAPI documented.
- **API contract:** Generate an OpenAPI spec from NestJS DTOs and a typed client for React. Avoid tRPC so the API remains usable by future mobile apps and integrations.
- **Sessions:** Secure `httpOnly` cookies backed by Redis. No JWTs in `localStorage`.
- **Files:** Presigned S3 uploads; malware scan in the worker before instructors can download submissions.
- **Jobs:** BullMQ for email, imports, file scanning, and notifications.
- **Search:** PostgreSQL full-text search initially.
- **Auth:** OIDC preferred; SAML fallback via a well-maintained library or managed identity broker. Just-in-time user provisioning and IdP-group-to-role mapping.

## 3. Proposed repository layout

```text
apps/
  web/                 # React + Vite
  api/                 # NestJS + Fastify
  worker/              # BullMQ jobs
packages/
  ui/                  # Design system, accessible components (planned)
  contracts/           # Shared Zod schemas, API types
  api-client/          # Generated TypeScript client (planned)
  config/              # Shared lint, TypeScript, and tool config (planned)
infra/
  docker/              # Local Postgres, Redis, S3 storage, Mailpit
  deploy/              # Production deployment manifests (planned)
docs/
  adr/                 # Architecture decisions
  runbooks/            # Operations and incident procedures (planned)
```

Use npm workspaces and Turborepo. Keep environment variables validated with Zod at startup.

## 4. Domain modules and data model

### NestJS modules

`auth`, `users`, `roles`, `terms`, `courses`, `sections`, `enrollments`, `content`, `files`, `assignments`, `submissions`, `gradebook`, `announcements`, `notifications`, `admin`, `audit`.

### Core tables

`users`, `roles`, `user_roles`, `terms`, `courses`, `sections`, `enrollments`, `modules`, `lessons`, `content_items`, `files`, `assignments`, `submissions`, `submission_files`, `gradebook_items`, `grades`, `announcements`, `notifications`, `audit_events`.

### Rules

- Store timestamps in UTC; render in the institution's timezone.
- Enforce authorization in services, not only in the UI.
- Use database constraints for enrollment uniqueness and one grade per student/item.
- Put grade, enrollment, and role changes into the audit log.
- Use UUIDs and Prisma migrations.

**MVP gradebook simplification:** points only, no weighted categories. This avoids a large amount of complexity early.

## 5. Frontend approach

- **Routing:** React Router
- **Server state:** TanStack Query
- **UI state:** Zustand only where needed
- **Forms:** React Hook Form + Zod
- **Styling:** Tailwind CSS + shadcn/ui/Radix
- **Rich text:** TipTap with server-side HTML sanitization
- **Tables:** TanStack Table
- **Drag and drop:** dnd-kit for content ordering
- **Dates:** date-fns with institution timezone handling
- **Testing:** Vitest, Testing Library, MSW, Playwright
- **Accessibility:** WCAG 2.1 AA, keyboard navigation, focus management, axe checks in CI

## 6. Security and compliance

- SSO only in production; first admin bootstrapped via CLI or environment.
- RBAC plus course-scoped roles.
- CSRF protection, secure cookies, CORS allowlist, CSP, HSTS, and rate limiting.
- Zod validation on every request; sanitize all rich text.
- File type and size limits, presigned URLs, and malware scanning.
- Audit logs for grades, enrollment, role changes, and admin actions.
- FERPA/GDPR baseline: retention, export/delete processes, least-privilege access, encrypted backups.
- Secrets in a secret manager; no secrets in the repository.
- Dependency scanning, container scanning, and OWASP ASVS checklist.

## 7. Delivery phases

| Phase | Duration | Deliverables |
|---|---:|---|
| 0. Product and architecture | 1–2 weeks | MVP user stories, wireframes, data model, API contract sketch, threat model, ADRs |
| 1. Foundation | 2–3 weeks | Monorepo, CI, local Docker environment, API skeleton, database, design system, SSO integration start |
| 2. Academic core | 3–4 weeks | Terms, courses, sections, enrollment, admin CRUD, CSV import, role-aware dashboards |
| 3. Content | 2–3 weeks | Modules, lessons, TipTap editor, file uploads, publishing, reordering |
| 4. Assignments and grades | 4–5 weeks | Assignments, submissions, grading, feedback, gradebook, CSV export |
| 5. Engagement and hardening | 3–4 weeks | Announcements, notifications, email, accessibility audit, security review, load testing, backups, pilot |

**Estimated MVP:** 15–20 weeks with roughly 2 frontend and 2 backend engineers plus design/product support. Full LMS parity is a 12–24 month effort.

## 8. Quality gates

- Every critical flow has integration and E2E coverage: login, course creation, enrollment, publish lesson, submit assignment, grade, view grade.
- Contract tests for the API client.
- Accessibility audit before pilot.
- Security review and dependency scan before production.
- Backup and restore tested before launch.
- Load test the pilot cohort; avoid premature scale optimization.
- Upgrade and migration rehearsal on staging.

## 9. Deployment and operations

### Recommended low-ops setup

- Dockerized web/API/worker on a managed PaaS or a single VM
- Managed PostgreSQL with point-in-time recovery
- Managed Redis
- S3-compatible object storage
- CDN for static assets
- Transactional email provider
- Sentry, structured logs, health checks, and uptime monitoring

Avoid Kubernetes until there is a demonstrated operational need.

## 10. Main risks

- **Scope:** a custom LMS can absorb years. Protect the MVP boundary.
- **SSO/SAML:** start early; use OIDC if the IdP supports it.
- **Grading logic:** keep the MVP points-based; add weights and categories later.
- **File handling:** submissions need scanning and secure download URLs.
- **Accessibility:** rich text and complex tables are common failure points.
- **Operations:** custom software means you own uptime, backups, and patching.

## 11. Decisions still needed

1. Deployment target: managed PaaS, single VM, or cloud infrastructure?
2. Does the institution IdP support OIDC, or is SAML required?
3. Is there existing LMS data to migrate?
4. Preferred email and file-storage providers?
5. Team size and target launch date?
6. Should LTI integration move into the MVP?

## 12. Implementation status

- [x] Monorepo scaffold with npm workspaces and Turborepo
- [x] React + Vite web shell
- [x] NestJS + Fastify API with health endpoint
- [x] Shared Zod contracts
- [x] Prisma starter schema
- [x] BullMQ worker scaffold
- [x] Local Docker dependencies
- [x] CI workflow
- [x] Institution SSO
- [x] Users, roles, and authorization
- [x] Terms and courses
- [x] Sections and enrollment
- [x] Course content
- [x] Assignments and gradebook
- [x] Tests and quizzes, including document import into question banks
- [x] Academic registrar workflows
- [x] Exam officer results, approvals, corrections, and reports
- [ ] Announcements and notifications
- [ ] Pilot hardening and launch

**Next build milestone:** announcements and notifications, followed by pilot hardening and launch.
