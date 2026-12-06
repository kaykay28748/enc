# ENC LMS

A custom learning management system built with React, Vite, NestJS, Fastify, PostgreSQL, Redis, and a BullMQ worker.

## Documentation

- [Indicative build estimate](docs/ESTIMATE.md)
- [Product and delivery plan](docs/PLAN.md)
- [System overview, directories, and libraries](docs/SYSTEM.md)
- [Tests and quizzes guide](docs/TESTS-AND-QUIZZES.md)

## Requirements

- Node.js 22.12 or newer
- npm 10 or newer
- Docker Desktop for local PostgreSQL, Redis, S3-compatible storage, and Mailpit

## Quick start

```powershell
npm install
Copy-Item .env.example .env
npm run db:up
npm run db:generate
npm run db:deploy
npm run dev
```

The web app runs at `http://localhost:5173`. The API runs at `http://localhost:3000`, with Swagger at `http://localhost:3000/api/docs`.
The Vite `/api` proxy forwards to `http://127.0.0.1:3000`; keep the API running while using the web app. A `502 Bad Gateway` from `/api/v1/auth/me` means the API is not reachable at that address.

Open the web app and use development sign-in with the seeded local administrator defaults:

- Email: `admin@example.edu`
- Role: `Administrator`

You can also create additional local users by changing the email and role in the sign-in form. Development sign-in is automatically disabled when `NODE_ENV=production`.

To bootstrap a real administrator account, set `ADMIN_EMAIL` and `ADMIN_NAME` in `.env` before starting the API. The API upserts that user as an active administrator on startup.

## Authentication

- Sessions are random, server-side, and stored in Redis.
- The session cookie is `httpOnly` and `SameSite=Lax`; `SESSION_COOKIE_SECURE=true` is required in production.
- Authorization uses role-resolved permission keys and supports multiple roles per account.
- The legacy `ADMIN` role remains a super-role during migration. `SYSTEM_ADMIN` is limited to account/auth management, audit reads, health, and backup operations; it has no academic content, enrollment, or grade permissions.
- Accounts created from the admin directory receive a one-time temporary password and can sign in with email/password or institution SSO.
- Institution SSO uses OIDC authorization code flow with PKCE, state, and nonce validation.
- Set `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, and `OIDC_REDIRECT_URI` together to enable SSO.
- Register `http://localhost:3000/api/v1/auth/sso/callback` (or your deployed callback URL) with the identity provider.

Current authentication endpoints:

| Endpoint | Function |
|---|---|
| `GET /api/v1/auth/config` | Public sign-in method configuration |
| `POST /api/v1/auth/dev-login` | Local development sign-in |
| `POST /api/v1/auth/password-login` | Sign in with an admin-issued password |
| `GET /api/v1/auth/me` | Current authenticated user |
| `POST /api/v1/auth/logout` | Destroy the current session |
| `GET /api/v1/auth/sso/start` | Start OIDC authorization |
| `GET /api/v1/auth/sso/callback` | Complete OIDC authorization |

## Terms and courses

Academic registrars and authorized instructors can manage the academic catalog. `SYSTEM_ADMIN` cannot access courses or academic records; the legacy `ADMIN` role retains migration-era superuser access.

- Course visibility is permission- and role-aware: instructors see courses they teach, and students see actively enrolled courses.
- Instructors can only edit their own courses and cannot reassign them to another user.
- Course codes are normalized to uppercase and must be unique within a term.
- Term writes are administrator-only; list and filter endpoints are available to signed-in users.

Current catalog endpoints:

| Endpoint | Function |
|---|---|
| `GET /api/v1/terms` | Lists academic terms |
| `POST /api/v1/terms` | Creates a term; administrator only |
| `PATCH /api/v1/terms/:id` | Updates a term; administrator only |
| `GET /api/v1/courses` | Lists courses visible to the current user |
| `GET /api/v1/courses/:id` | Returns a visible course |
| `POST /api/v1/courses` | Creates a course; administrator or instructor |
| `PATCH /api/v1/courses/:id` | Updates a course; administrator or owning instructor |

## System administration

The `SYSTEM_ADMIN` workspace is available at `/`, `/admin/users`, `/admin/audit-logs`, and `/admin/system-health`. Routes and API actions are permission-gated; the UI is not the security boundary. Its granted permissions are `user:read`, `user:create`, `user:update`, `user:role_assign`, `user:status_change`, `auth:reset_credentials`, `audit:read`, `system:health_read`, and `system:backup_trigger`. It cannot view or mutate academic content, enrollments, exam questions, candidate answers, or grades.

User accounts support service number, rank, phone, multiple roles, and `ACTIVE`, `SUSPENDED`, or `TRANSFERRED` status. Role changes cannot modify the acting administrator's own roles; actions require audit logging, and sensitive changes require a reason and explicit confirmation in the UI. Audit events have read-only APIs and CSV export is itself audited.

| Endpoint | Function |
|---|---|
| `GET /api/v1/admin/system/summary` | System-admin dashboard KPIs, authorized recent events, and service status |
| `GET /api/v1/admin/users` | Searchable, filterable, paginated account directory |
| `POST /api/v1/admin/users` | Create an account and return its temporary password once |
| `POST /api/v1/admin/users/import/validate` | Validate CSV rows before import |
| `POST /api/v1/admin/users/import` | Atomically create validated accounts |
| `PATCH /api/v1/admin/users/:id` | Update non-academic profile fields |
| `PUT /api/v1/admin/users/:id/roles` | Replace roles; rejects self-role changes |
| `PATCH /api/v1/admin/users/:id/status` | Activate, suspend, or transfer an account |
| `POST /api/v1/admin/users/:id/reset-credentials` | Reset password, clear lockout, and revoke active sessions |
| `GET /api/v1/admin/audit-logs` | Read-only, filtered audit query |
| `POST /api/v1/admin/audit-logs/export` | Export filtered CSV and record the export |
| `GET /api/v1/admin/system/health` | Database, Redis, worker queue, and backup diagnostics |
| `POST /api/v1/admin/system/backups` | Trigger a PostgreSQL custom-format backup using `pg_dump` |

Backups are written to `SYSTEM_BACKUP_DIR` (default: `backups/`). Set `PG_DUMP_PATH` if `pg_dump` is not on the API process `PATH`. Storage and offline-sync health are reported as unavailable until those services are configured; they are not reported as healthy or as empty queues.

## Sections and enrollment

Administrators manage official course enrolments. The assigned instructor and active co-instructors can view the roster and manage course sections; roster writes are reserved for administrators.

- Students see a course only while they have an active enrollment.
- Administrators can enroll active users, assign optional sections, change course roles, and deactivate enrollments.
- Instructors can view rosters for their courses but cannot change official enrolments.
- Active co-instructors can access course teaching tools and view the roster after an administrator assigns that course role.
- Course instructors cannot be assigned to system students; students are enrolled with the student course role.
- Section names are unique within a course, and sections can only be deleted after enrollments are moved.
- Enrollment, section, and visibility rules are enforced by the API.

Current section and enrollment endpoints:

| Endpoint | Function |
|---|---|
| `GET /api/v1/courses/:courseId/sections` | Lists course sections; course manager only |
| `POST /api/v1/courses/:courseId/sections` | Creates a section; course manager only |
| `PATCH /api/v1/courses/:courseId/sections/:sectionId` | Renames a section; course manager only |
| `DELETE /api/v1/courses/:courseId/sections/:sectionId` | Deletes an empty section; course manager only |
| `GET /api/v1/courses/:courseId/enrollments` | Lists and filters the roster; course manager only |
| `GET /api/v1/courses/:courseId/enrollments/candidates` | Searches active users not yet enrolled; administrator only |
| `POST /api/v1/courses/:courseId/enrollments` | Enrolls a user; administrator only |
| `PATCH /api/v1/courses/:courseId/enrollments/:enrollmentId` | Updates role, section, or status; administrator only |
| `GET /api/v1/enrollments/summary` | Counts active enrollments visible to the current user |

## Course content

Course managers build modules and lessons from the course detail page.

- Managers can create, edit, reorder, and delete modules and lessons.
- Lessons support draft/published status; students see only published lessons.
- Reorder and content changes are validated and recorded in audit events.

Current content endpoints:

| Endpoint | Function |
|---|---|
| `GET /api/v1/courses/:courseId/modules` | Lists modules and lessons (published-only for students) |
| `POST /api/v1/courses/:courseId/modules` | Creates a module; course manager only |
| `PUT /api/v1/courses/:courseId/modules/reorder` | Reorders modules; course manager only |
| `PATCH /api/v1/courses/:courseId/modules/:moduleId` | Updates a module; course manager only |
| `DELETE /api/v1/courses/:courseId/modules/:moduleId` | Deletes a module and its lessons; course manager only |
| `POST /api/v1/courses/:courseId/modules/:moduleId/lessons` | Creates a lesson; course manager only |
| `PUT /api/v1/courses/:courseId/modules/:moduleId/lessons/reorder` | Reorders lessons; course manager only |
| `PATCH /api/v1/courses/:courseId/modules/:moduleId/lessons/:lessonId` | Updates a lesson; course manager only |
| `DELETE /api/v1/courses/:courseId/modules/:moduleId/lessons/:lessonId` | Deletes a lesson; course manager only |

## Scripts

| Command | Function |
|---|---|
| `npm run dev` | Start all development processes |
| `npm run build` | Build all workspaces |
| `npm run typecheck` | Typecheck all workspaces |
| `npm test` | Run all workspace tests |
| `npm run lint` | Run Biome checks |
| `npm run format` | Format with Biome |
| `npm run db:up` | Start local PostgreSQL, Redis, S3-compatible storage, and Mailpit |
| `npm run db:down` | Stop local infrastructure |
| `npm run db:generate` | Generate the Prisma client |
| `npm run db:migrate` | Create and apply a development migration |
| `npm run db:deploy` | Apply existing migrations |

## Workspace layout

- `apps/web`: React/Vite frontend
- `apps/api`: NestJS/Fastify API
- `apps/worker`: background jobs
- `packages/contracts`: shared Zod schemas and types
- `infra/docker`: local infrastructure

## Database

Prisma configuration lives in `apps/api/prisma.config.ts`, and the schema lives in `apps/api/prisma/schema.prisma`.

```powershell
npm run db:generate
npm run db:migrate
```

## Status

Authentication, catalog, enrollment, and course-content milestones are in place: Redis-backed sessions, development sign-in, OIDC SSO integration, role guards, administrator bootstrap, user management, academic terms, courses, sections, enrollment, course modules/lessons, and a navy-and-white role-aware web app. The next milestone is assignments and gradebook.
