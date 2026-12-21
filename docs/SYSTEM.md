# System Overview

This document describes the parts of the ENC LMS, what each one does, how the directories are organized, and the libraries used or planned.

## 1. Runtime architecture

```text
Browser
  └── React SPA (apps/web)
        └── /api/v1 requests
              └── NestJS API (apps/api)
                    ├── PostgreSQL          application data
                    ├── Redis               sessions, cache, job queue
                    ├── S3-compatible store files and submissions
                    └── BullMQ jobs
                          └── Worker (apps/worker)
                                ├── email
                                ├── CSV imports
                                ├── file scanning
                                └── notifications
```

The system is a **modular monolith** plus a background worker. The API and worker share the same database and queue infrastructure but run as separate processes.

## 2. Functional parts

### 2.1 Web application (`apps/web`)

The browser-facing single-page application.

- Renders the application shell and navigation.
- Provides development sign-in, institution SSO entry, and session-aware routing.
- Hides navigation and routes that the signed-in user cannot access.
- Provides permission-gated academic and System Admin workspaces.
- Uses a navy-and-white visual theme with no gradients.
- Talks to the API through `/api/v1`.
- Uses TanStack Query for server state and caching.
- Shows role-appropriate metrics; the System Admin dashboard includes security and infrastructure status.
- Is styled with Tailwind CSS.
- Uses React Router for client-side routing.
- Hosts course content, assignments, gradebook, tests and quizzes, registrar, and exam-officer screens.

Current routes:

| Route | Function |
|---|---|
| `/login` | Password, development, and institution SSO sign-in |
| `/` | Role-driven dashboard; System Admin sees platform/security metrics |
| `/courses` | Role-aware term and course catalog |
| `/courses/:courseId` | Course details, content, sections, and roster management |
| `/assignments` | Assignment and submission workspace |
| `/quizzes` | Assessment and quiz workspace |
| `/gradebook` | Gradebook |
| `/profile` | Current user profile |
| `/exam-officer` | Exam Officer dashboard |
| `/exam-officer/approvals` | Assessment approvals |
| `/exam-officer/exam-schedule` | Approved exam schedule |
| `/exam-officer/results-submissions` | Course result submissions |
| `/exam-officer/final-grades` | Final grade adjustments |
| `/exam-officer/results-approval` | Result approvals |
| `/exam-officer/reports` | Examination reports |
| `/exam-officer/corrections` | Correction requests |
| `/exam-officer/audit` | Exam Officer audit trail |
| `/registrar` | Registrar dashboard |
| `/registrar/students` | Student registration |
| `/registrar/courses` | Promotional courses and subjects |
| `/registrar/enrollments` | Enrollment management |
| `/registrar/assignments` | Instructor assignments |
| `/registrar/exam-schedule` | Exam scheduling |
| `/registrar/results` | Course results |
| `/admin/users` | Permission-gated user and role directory |
| `/admin/audit-logs` | Read-only, filtered audit trail |
| `/admin/system-health` | Infrastructure and backup diagnostics |
| `/403` | Authenticated forbidden screen |
| `/admin` | Redirects to the user directory |
| `*` | Not-found page |

### 2.2 API (`apps/api`)

The authoritative application backend.

- Exposes REST endpoints under `/api/v1`.
- Validates configuration at startup.
- Applies CORS and security headers.
- Generates OpenAPI documentation at `/api/docs`.
- Owns authentication, authorization, business rules, and validation.
- Provides Redis-backed sessions, local development sign-in, and OIDC SSO.
- Enforces authentication and permissions globally; role permissions are resolved by the shared contract.
- Bootstraps an administrator from `ADMIN_EMAIL` when configured.
- Owns terms, courses, sections, enrollment, and course content (modules/lessons), including role-aware visibility and course-scoped management rules.
- Owns assignments, submissions, grading, registrar and exam-officer workflows, and append-only audit logging.
- Connects to PostgreSQL through Prisma and the `pg` driver adapter.
- Connects to Redis for sessions and OIDC state; BullMQ uses the same Redis instance.
- System Admin endpoints are permission-gated; the role cannot access academic records or assessment content.
- Manual PostgreSQL backups use `pg_dump`; storage and offline-sync health remain explicitly unavailable until integrations exist.

Current endpoints:

| Endpoint | Function |
|---|---|
| `GET /api/v1/health` | Returns status, version, and timestamp |
| `GET /api/v1/auth/config` | Returns enabled sign-in methods |
| `POST /api/v1/auth/dev-login` | Creates a local development session |
| `POST /api/v1/auth/password-login` | Creates a password-authenticated session |
| `GET /api/v1/auth/me` | Returns the current user |
| `POST /api/v1/auth/logout` | Destroys the session and clears the cookie |
| `GET /api/v1/auth/sso/start` | Starts the OIDC authorization flow |
| `GET /api/v1/auth/sso/callback` | Completes the OIDC flow and starts a session |
| `GET /api/v1/users` | Lists and filters users; administrator only |
| `PATCH /api/v1/users/:id/role` | Changes a system role; administrator only |
| `PATCH /api/v1/users/:id/status` | Activates or deactivates a user; administrator only |
| `GET /api/v1/admin/system/summary` | Returns System Admin KPIs, authorized recent events, and service health |
| `GET /api/v1/admin/users` | Searches and paginates profile, role, and status records |
| `POST /api/v1/admin/users` | Creates an account and returns its temporary password once |
| `POST /api/v1/admin/users/import/validate` | Validates bulk-import rows |
| `POST /api/v1/admin/users/import` | Atomically creates validated accounts |
| `PATCH /api/v1/admin/users/:id` | Updates non-academic profile fields |
| `PUT /api/v1/admin/users/:id/roles` | Replaces user roles; rejects self-role changes |
| `PATCH /api/v1/admin/users/:id/status` | Activates, suspends, or transfers an account |
| `POST /api/v1/admin/users/:id/reset-credentials` | Resets password, lockout state, and active sessions |
| `GET /api/v1/admin/audit-logs` | Queries immutable audit events |
| `POST /api/v1/admin/audit-logs/export` | Exports filtered audit events and records the export |
| `GET /api/v1/admin/system/health` | Returns infrastructure, queue, and backup diagnostics |
| `POST /api/v1/admin/system/backups` | Triggers a `pg_dump` backup |
| `GET /api/v1/terms` | Lists academic terms |
| `POST /api/v1/terms` | Creates a term; administrator only |
| `PATCH /api/v1/terms/:id` | Updates a term; administrator only |
| `GET /api/v1/courses` | Lists courses visible to the current user |
| `GET /api/v1/courses/:id` | Returns a visible course |
| `POST /api/v1/courses` | Creates a course; administrator or instructor |
| `PATCH /api/v1/courses/:id` | Updates a course; administrator or owning instructor |
| `GET /api/v1/courses/:courseId/sections` | Lists sections; course manager only |
| `POST /api/v1/courses/:courseId/sections` | Creates a section; course manager only |
| `PATCH /api/v1/courses/:courseId/sections/:sectionId` | Renames a section; course manager only |
| `DELETE /api/v1/courses/:courseId/sections/:sectionId` | Deletes an empty section; course manager only |
| `GET /api/v1/courses/:courseId/enrollments` | Lists and filters course enrollments; course manager only |
| `GET /api/v1/courses/:courseId/enrollments/candidates` | Searches active users not yet enrolled; administrator only |
| `POST /api/v1/courses/:courseId/enrollments` | Enrolls a user; administrator only |
| `PATCH /api/v1/courses/:courseId/enrollments/:enrollmentId` | Updates role, section, or status; administrator only |
| `GET /api/v1/enrollments/summary` | Counts active enrollments visible to the current user |
| `GET /api/v1/courses/:courseId/modules` | Lists modules; managers see drafts, students see published lessons |
| `POST /api/v1/courses/:courseId/modules` | Creates a module; course manager only |
| `PUT /api/v1/courses/:courseId/modules/reorder` | Reorders modules; course manager only |
| `PATCH /api/v1/courses/:courseId/modules/:moduleId` | Updates a module; course manager only |
| `DELETE /api/v1/courses/:courseId/modules/:moduleId` | Deletes a module and its lessons; course manager only |
| `POST /api/v1/courses/:courseId/modules/:moduleId/lessons` | Creates a lesson; course manager only |
| `PUT /api/v1/courses/:courseId/modules/:moduleId/lessons/reorder` | Reorders lessons; course manager only |
| `PATCH /api/v1/courses/:courseId/modules/:moduleId/lessons/:lessonId` | Updates a lesson; course manager only |
| `DELETE /api/v1/courses/:courseId/modules/:moduleId/lessons/:lessonId` | Deletes a lesson; course manager only |

### 2.3 Worker (`apps/worker`)

A separate BullMQ process for work that should not block HTTP requests.

- Consumes the `notifications` queue; failed queue jobs are surfaced in System Admin health diagnostics.
- Currently validates a notification job and logs the intended delivery.
- Will send email, process CSV imports, scan uploaded files, fan out notifications, and perform scheduled cleanup.
- Shuts down gracefully when the process receives `SIGINT` or `SIGTERM`.

### 2.4 Shared contracts (`packages/contracts`)

A shared package for schemas and types used across processes.

- Defines runtime validation with Zod.
- Exports TypeScript types inferred from those schemas.
- Keeps the API, worker, and web app aligned on payload shapes.
- Currently defines health, notifications, authentication, permissions, admin users, audit logs, backups, terms, courses, sections, enrollments, course content, and API errors.
- Will define request/response schemas for all public modules.

### 2.5 PostgreSQL

The system of record.

- Stores user profile and credential state, scoped roles, terms, courses, sections, enrollments, content, assignments, submissions, grades, announcements, backups, and append-only audit events.
- Enforces uniqueness and relational integrity.
- Uses Prisma migrations.
- Uses UTC timestamps and full-text search initially.

### 2.6 Redis

Supporting infrastructure.

- Stores server-side session records with expiry.
- Stores short-lived OIDC state, nonce, and PKCE verifier records.
- Backs rate limiting and short-lived cache entries as they are added.
- Provides the BullMQ queue backing store.

### 2.7 S3-compatible object storage

Planned file storage.

- Stores course files, assignment attachments, and submission uploads.
- Uses presigned URLs so large files do not pass through the API.
- Supports malware scanning before instructor downloads.
- Uses Silo locally, a maintained MinIO-compatible fork that reads the same `MINIO_*` environment variables and exposes the same S3 API and health endpoint. Official MinIO images are no longer anonymously pullable.

### 2.8 Mailpit (local only)

Captures outgoing email during local development so notification flows can be tested without sending real mail.

### 2.9 Docker Compose (`infra/docker`)

Provides local development dependencies: PostgreSQL, Redis, Silo for S3-compatible storage, and Mailpit. Application processes still run through npm scripts.

### 2.10 CI (`.github/workflows`)

Runs on pushes and pull requests: install, lint, typecheck, test, and build.

## 3. Directory structure and responsibilities

```text
.
├── apps/
│   ├── api/                 NestJS API
│   ├── web/                 React SPA
│   └── worker/              BullMQ background worker
├── packages/
│   └── contracts/           Shared Zod schemas and TypeScript types
├── infra/
│   └── docker/              Local dependency stack
├── docs/
│   ├── PLAN.md              Product and delivery plan
│   └── SYSTEM.md            This document
├── .github/workflows/       Continuous integration
├── biome.json               Lint and format rules
├── turbo.json               Task graph and caching
├── tsconfig.base.json       Shared strict TypeScript settings
├── package.json             Workspace root and scripts
└── package-lock.json        Locked dependency graph
```

### 3.1 Root files

| Path | Function |
|---|---|
| `package.json` | Declares npm workspaces, root scripts, shared dev tools, and security overrides |
| `package-lock.json` | Exact installed dependency graph; committed for reproducible installs |
| `turbo.json` | Defines `build`, `dev`, `typecheck`, and `test` task behavior |
| `tsconfig.base.json` | Shared strict TypeScript baseline |
| `biome.json` | Formatter, linter, import organization, and decorator parser settings |
| `.editorconfig` | Consistent whitespace and line endings |
| `.env.example` | Documents required environment variables without secrets |
| `.gitignore` | Excludes dependencies, build output, local env files, and generated data |
| `README.md` | Project overview and quick-start instructions |
| `LICENSE` | MIT license |

### 3.2 `apps/web`

| Path | Function |
|---|---|
| `package.json` | Web dependencies and dev/build/typecheck scripts |
| `vite.config.ts` | Vite plugins, dev server port, and `/api` proxy to the API |
| `index.html` | SPA host document and metadata |
| `tsconfig.json` | Browser TypeScript configuration |
| `src/main.tsx` | React entry point and TanStack Query provider |
| `src/App.tsx` | Router, protected route layout, and admin route guard |
| `src/styles.css` | Tailwind import and global styles |
| `src/auth/auth-hooks.ts` | Current-user and auth-config queries |
| `src/auth/RequireAuth.tsx` | Redirects unauthenticated users to sign-in |
| `src/auth/RequireRole.tsx` | Renders the forbidden screen for missing roles |
| `src/auth/RequirePermission.tsx` | Redirects users without required permissions to `/403` |
| `src/components/AppShell.tsx` | Navigation shell, user header, and sign-out |
| `src/components/courses/CourseForm.tsx` | Course create and edit form |
| `src/components/courses/TermForm.tsx` | Term create and edit form |
| `src/components/sections/SectionManager.tsx` | Section creation, editing, and empty-section deletion |
| `src/components/enrollments/EnrollmentManager.tsx` | Roster viewing; administrator-only enrollment and status controls |
| `src/pages/Login.tsx` | Password, development sign-in, and SSO entry |
| `src/pages/Dashboard.tsx` | Role-specific dashboard dispatcher |
| `src/pages/Courses.tsx` | Term management and course catalog |
| `src/pages/CourseDetail.tsx` | Course overview, sections, and roster management |
| `src/pages/SystemAdminDashboard.tsx` | System Admin KPIs, security activity, and infrastructure |
| `src/pages/AdminUsers.tsx` | User search, profile edits, role/status workflows, and CSV import |
| `src/pages/AdminAuditLogs.tsx` | Filtered audit table, CSV export, and JSON inspection |
| `src/pages/AdminSystemHealth.tsx` | Service status and backup history |
| `src/pages/Forbidden.tsx` | 403 screen |
| `src/pages/Placeholder.tsx` | Shared "coming next" screen |
| `src/pages/NotFound.tsx` | 404 screen |
| `src/lib/api.ts` | Typed API fetch helpers, errors, and session/catalog calls |
| `src/lib/dates.ts` | Local date formatting and datetime-local conversion |
| `src/lib/roles.ts` | Shared system-role labels, ordering, and staff checks |

### 3.3 `apps/api`

| Path | Function |
|---|---|
| `package.json` | API dependencies and development/build/test scripts |
| `tsconfig.json` | API TypeScript configuration; ESM output for NestJS 12 |
| `tsconfig.build.json` | Build configuration that excludes tests |
| `vitest.config.ts` | API test runner configuration |
| `prisma.config.ts` | Prisma 7 datasource, schema, and migration paths |
| `prisma/schema.prisma` | Database models, including user credentials and backup history |
| `prisma/migrations/` | Applied SQL migrations and migration lock |
| `src/main.ts` | Application bootstrap, cookies, CORS, Helmet, prefix, Swagger, and server start |
| `src/app.module.ts` | Root module and global configuration |
| `src/config/env.ts` | Startup environment validation with Zod |
| `src/common/` | Public/role decorators, current-user decorator, guards, Zod pipe, request types |
| `src/prisma/` | Global Prisma module and `pg` driver-adapter service |
| `src/redis/` | Global lazy Redis module and shutdown handling |
| `src/auth/` | Session, OIDC, auth service, and auth controller |
| `src/admin/` | Permission-guarded user administration, audit, health, and backup endpoints |
| `src/users/` | Administrator user listing and role/status management |
| `src/terms/` | Term listing, creation, updates, and audit events |
| `src/courses/` | Role-aware course listing, creation, updates, visibility, and course-manager checks |
| `src/sections/` | Course section listing, creation, renaming, deletion, and audit events |
| `src/enrollments/` | Enrollment search, candidate lookup, roster changes, summary counts, and audit events |
| `src/content/` | Course module/lesson CRUD, ordering, visibility, and audit events |
| `src/bootstrap/` | Administrator bootstrap service |
| `src/health/health.module.ts` | Health feature module |
| `src/health/health.controller.ts` | Public health endpoint |
| `src/health/health.controller.test.ts` | API health integration test |
| `dist/` | Generated build output; not committed |

Planned module folders under `src/`: `files`, `assignments`, `submissions`, `gradebook`, `announcements`, `notifications`, `admin`, and `audit`.

### 3.4 `apps/worker`

| Path | Function |
|---|---|
| `package.json` | Worker dependencies and scripts |
| `tsconfig.json` | Node TypeScript configuration |
| `src/main.ts` | BullMQ worker startup, job handling, logging, and shutdown |
| `dist/` | Generated build output; not committed |

### 3.5 `packages/contracts`

| Path | Function |
|---|---|
| `package.json` | Package exports and scripts |
| `tsconfig.json` | CommonJS TypeScript build configuration |
| `src/index.ts` | Shared Zod schemas and inferred types |
| `dist/` | Generated package output; not committed |

### 3.6 `infra/docker`

| Path | Function |
|---|---|
| `compose.yaml` | PostgreSQL 17, Redis 7, Silo S3 storage, and Mailpit services with volumes and health checks |

### 3.7 `docs`

| Path | Function |
|---|---|
| `PLAN.md` | Scope, architecture, phases, risks, and decisions |
| `SYSTEM.md` | System parts, directory responsibilities, and library reference |
| `adr/` | Planned architecture decision records |

### 3.8 `.github`

| Path | Function |
|---|---|
| `workflows/ci.yml` | CI pipeline for install, lint, typecheck, test, and build |

## 4. Libraries and their functions

### 4.1 Currently installed direct libraries and tools

| Library/tool | Where | Function |
|---|---|---|
| npm workspaces | Root | Manages the monorepo and shared dependency installation |
| Turborepo | Root | Runs and caches workspace tasks in dependency order |
| TypeScript | Root and all packages | Static typing and compilation |
| Biome | Root | Lint, format, import organization, and decorator parsing |
| React | Web | Component UI runtime |
| React DOM | Web | Browser rendering |
| React Router | Web | Client-side routing |
| TanStack Query | Web | API data fetching, caching, retries, and background refresh |
| Lucide React | Web | Accessible SVG icon components |
| Tailwind CSS | Web | Utility-first styling |
| `@tailwindcss/vite` | Web | Tailwind integration for Vite |
| Vite | Web | Development server and production bundler |
| `@vitejs/plugin-react` | Web | React Fast Refresh and JSX transform |
| `@types/react`, `@types/react-dom` | Web | React TypeScript declarations |
| NestJS Common/Core | API | Framework, dependency injection, modules, and HTTP abstractions |
| NestJS Fastify platform | API | Fastify HTTP adapter |
| NestJS Config | API | Environment and configuration access |
| NestJS Swagger | API | OpenAPI document generation and Swagger UI |
| `@fastify/cookie` | API | Session cookie parsing and writing |
| `@fastify/helmet` | API | Security headers |
| `@fastify/static` | API | Static asset serving required by Swagger UI |
| `openid-client` | API | OIDC discovery, PKCE, state/nonce checks, and token exchange |
| `@prisma/adapter-pg` | API | Prisma 7 PostgreSQL driver adapter |
| `pg` | API | PostgreSQL driver used by the Prisma adapter |
| ioredis | API and worker | Redis client for sessions, OIDC state, and BullMQ |
| `reflect-metadata` | API | Runtime metadata required by Nest decorators |
| RxJS | API | Reactive primitives used by Nest internals |
| Prisma CLI | API | Schema validation, client generation, and migrations |
| Prisma Client | API | Typed PostgreSQL database client |
| `@nestjs/testing` | API | Test module construction |
| Vitest | API | Unit and integration test runner |
| `tsc-watch` | API | TypeScript watch build and automatic server restart |
| `@types/node` | API and worker | Node.js type declarations |
| `@types/pg` | API | PostgreSQL driver type declarations |
| BullMQ | Worker | Redis-backed job queues and workers |
| Zod | Contracts and API | Runtime validation and inferred TypeScript types |
| PostgreSQL 17 | Docker | Relational database |
| Redis 7 | Docker | Sessions, cache, and queues |
| Silo (`pgsty/silo`) | Docker | Local S3-compatible object storage; maintained MinIO fork used because official MinIO images are no longer anonymously available |
| Mailpit | Docker | Local SMTP capture and email inspection |

### 4.2 Shared dependency overrides

| Package | Reason |
|---|---|
| `effect` | Pinned to a patched 3.22.x release because Prisma's config package pins a version with a known ReDoS advisory |
| `esbuild` | Pinned to a patched release for the Windows development-server file-read advisory |

### 4.3 Planned additions

| Library/tool | Area | Planned function |
|---|---|---|
| React Hook Form | Web | Form state and validation |
| shadcn/ui + Radix | Web | Accessible component primitives |
| TipTap | Web | Rich-text editing for lessons and announcements |
| TanStack Table | Web | Gradebook and admin data tables |
| dnd-kit | Web | Reordering modules, lessons, and gradebook items |
| date-fns | Web | Timezone-aware date display and formatting |
| Zustand | Web | Small amount of local UI state, only when needed |
| MSW | Web tests | API mocking |
| Testing Library | Web tests | Component testing |
| Playwright | E2E | Browser flow tests |
| BullMQ | API | Enqueue notification, import, and scan jobs |
| AWS S3 SDK or compatible client | API | Presigned upload/download URLs |
| Nodemailer | API/worker | Transactional email |
| OpenAPI generator | Shared | Typed API client generation |
| Sentry SDK | Ops | Error tracking |
| Pino | Ops | Structured logging |
| class-validator/class-transformer | Optional | Only if Nest DTO validation needs arise; Zod is the default |

## 5. Data and request flow

1. A browser request enters the React app.
2. TanStack Query calls an API helper with the session cookie.
3. Vite proxies `/api` to NestJS in development.
4. NestJS resolves the Redis session, loads the user, and enforces role guards.
5. Login and SSO callbacks create a new random session token and set the `httpOnly` cookie.
6. OIDC uses a one-time state record, nonce, and PKCE verifier in Redis.
7. The API reads or writes PostgreSQL through Prisma and the `pg` adapter.
8. Long-running work is added to BullMQ.
9. The worker consumes the job, using the same database and contract schemas.
10. Files are uploaded directly to S3 with presigned URLs.
11. The API returns JSON validated by shared contracts.

## 6. Security boundaries

- The browser is untrusted; every rule is enforced on the server.
- The API is the only process that owns authorization decisions.
- The worker only performs jobs that the API has authorized and enqueued.
- Session cookies are `httpOnly`, `SameSite=Lax`, optionally secure, and backed by random server-side Redis records.
- Unsafe requests must have an `Origin` matching the configured web/CORS origins; do not rely on CORS alone as CSRF protection.
- Inactive users are rejected on every authenticated request, even if an old session exists.
- OIDC uses discovery, nonce, PKCE S256, one-time Redis transactions, and a browser-bound state cookie.
- SSO account linking rejects unverified email claims and conflicting subjects.
- Role changes prevent removing or deactivating the last active administrator.
- Course visibility is filtered on the server: administrators see all courses; instructors see courses they own or are actively enrolled in; students see active enrollments.
- Only administrators manage terms; instructors can only edit courses assigned to them and cannot reassign them.
- Administrators manage official enrollments; course owners and active co-instructors can view rosters and manage sections.
- Enrollments are unique per course and user; inactive enrollments remove student course visibility without deleting history.
- The database enforces that an enrolled section belongs to the same course, and a section cannot be deleted while enrollments reference it.
- System students cannot be enrolled under the course-instructor role.
- Development sign-in is forced off in production.
- Uploaded files are untrusted until scanned.
- Secrets come from environment variables or a secret manager, never source control.
- Administrative, roster, and catalog changes are written with their audit events in the same database transaction.
- Audit events also record sensitive changes such as login, role, account status, term, course, section, and enrollment changes.
